// Endpoint identico alla baseline 3.4.2 funzionante. Il caricamento è ora
// dinamico e limitato nel tempo: un errore CDN non blocca il modulo app.
export const SUPABASE_MODULE_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
export const SUPABASE_CLIENT_LOAD_TIMEOUT_MS = 8000;

function loadDeadline(promise, timeoutMs) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Caricamento client Supabase: timeout dopo ${timeoutMs} ms`)), timeoutMs);
  });
  return Promise.race([Promise.resolve(promise), timeout]).finally(() => clearTimeout(timer));
}

export async function loadSupabaseModule({
  importer = (url) => import(url),
  timeoutMs = SUPABASE_CLIENT_LOAD_TIMEOUT_MS,
  url = SUPABASE_MODULE_URL
} = {}) {
  const module = await loadDeadline(importer(url), timeoutMs);
  if (typeof module?.createClient !== 'function') {
    throw new Error('Il modulo Supabase non espone createClient.');
  }
  return module;
}
