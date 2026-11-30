// Immutable corrective entry for Chrono Flow 3.4.3.1.
// It owns the final bootstrap watchdog, so even a module-load failure cannot
// leave “Verifica dell’accesso in corso…” visible forever.
const BOOTSTRAP_WATCHDOG_MS = 15000;

function forceLoginFallback(message) {
  const loading = document.querySelector('#loading-view');
  const auth = document.querySelector('#auth-view');
  const configuration = document.querySelector('#configuration-view');
  const shell = document.querySelector('#app-shell');
  const error = document.querySelector('#auth-error');
  if (!loading || loading.hidden) return;
  loading.hidden = true;
  if (configuration) configuration.hidden = true;
  if (shell) shell.hidden = true;
  if (auth) auth.hidden = false;
  if (error) {
    error.textContent = message;
    error.hidden = false;
  }
}

const watchdog = window.setTimeout(() => {
  forceLoginFallback('Avvio scaduto. Ricarica l’app oppure accedi di nuovo.');
}, BOOTSTRAP_WATCHDOG_MS);

try {
  const { initialize } = await import('./app.js?v=3.4.3.1');
  await initialize();
} catch (error) {
  console.error('[Chrono Flow] entry bootstrap', error);
  forceLoginFallback('Avvio non completato. Ricarica l’app quando sei online.');
} finally {
  window.clearTimeout(watchdog);
  forceLoginFallback('Avvio non completato. Puoi accedere di nuovo.');
}
