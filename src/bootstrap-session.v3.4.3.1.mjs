export class BootstrapTimeoutError extends Error {
  constructor(label = 'Ripristino sessione', timeoutMs = 8000) {
    super(`${label}: timeout dopo ${timeoutMs} ms`);
    this.name = 'BootstrapTimeoutError';
    this.code = 'BOOTSTRAP_TIMEOUT';
  }
}

export function deadline(promise, timeoutMs = 8000, label = 'Ripristino sessione') {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new BootstrapTimeoutError(label, timeoutMs)), timeoutMs);
  });
  return Promise.race([Promise.resolve(promise), timeout])
    .finally(() => clearTimeout(timer));
}

/**
 * Termina sempre il bootstrap iniziale in uno dei due stati visibili:
 * authenticated -> Home; unauthenticated/error/timeout -> Login.
 */
export async function settleInitialSession({
  auth,
  onAuthenticated,
  onUnauthenticated,
  onError = () => {},
  timeoutMs = 8000
}) {
  try {
    const result = await deadline(auth.getSession(), timeoutMs, 'Ripristino sessione');
    if (result?.error) throw result.error;
    const user = result?.data?.session?.user || null;
    if (user) {
      await onAuthenticated(user);
      return { destination: 'home', user, error: null };
    }
    await onUnauthenticated();
    return { destination: 'login', user: null, error: null };
  } catch (error) {
    await onError(error);
    await onUnauthenticated(error);
    return { destination: 'login', user: null, error };
  }
}
