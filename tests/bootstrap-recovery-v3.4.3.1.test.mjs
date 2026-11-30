import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { settleInitialSession, BootstrapTimeoutError } from '../src/bootstrap-session.v3.4.3.1.mjs';
import { loadSupabaseModule, SUPABASE_MODULE_URL } from '../src/supabase-loader.v3.4.3.1.mjs';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [app, entry, client, worker, html] = await Promise.all([
  read('src/app.js'),
  read('src/app.v3.4.3.1.mjs'),
  read('src/supabase-client.v3.0.3.mjs'),
  read('sw.v3.4.3.1.js'),
  read('index.html')
]);

function harness(getSession) {
  const transitions = [];
  return {
    transitions,
    options: {
      auth: { getSession },
      timeoutMs: 25,
      onAuthenticated: async (user) => transitions.push(['home', user.id]),
      onUnauthenticated: async () => transitions.push(['login']),
      onError: async (error) => transitions.push(['error', error.name])
    }
  };
}

test('sessione già autenticata: il bootstrap abbandona loading verso Home', async () => {
  const h = harness(async () => ({ data: { session: { user: { id: 'user-auth' } } }, error: null }));
  const result = await settleInitialSession(h.options);
  assert.equal(result.destination, 'home');
  assert.deepEqual(h.transitions, [['home', 'user-auth']]);
});

test('sessione non autenticata: il bootstrap abbandona loading verso Login', async () => {
  const h = harness(async () => ({ data: { session: null }, error: null }));
  const result = await settleInitialSession(h.options);
  assert.equal(result.destination, 'login');
  assert.deepEqual(h.transitions, [['login']]);
});

test('errore ripristino sessione: viene mostrato Login, mai loading indefinito', async () => {
  const h = harness(async () => { throw new Error('storage unavailable'); });
  const result = await settleInitialSession(h.options);
  assert.equal(result.destination, 'login');
  assert.deepEqual(h.transitions, [['error', 'Error'], ['login']]);
});

test('timeout ripristino sessione: viene mostrato Login entro il limite', async () => {
  const h = harness(() => new Promise(() => {}));
  const started = Date.now();
  const result = await settleInitialSession(h.options);
  assert.equal(result.destination, 'login');
  assert.ok(result.error instanceof BootstrapTimeoutError);
  assert.ok(Date.now() - started < 250);
  assert.deepEqual(h.transitions, [['error', 'BootstrapTimeoutError'], ['login']]);
});

test('loader Supabase dinamico: successo, errore 404 e timeout sono osservabili', async () => {
  const module = await loadSupabaseModule({ importer: async (url) => ({ createClient: () => url }), timeoutMs: 25 });
  assert.equal(module.createClient(), SUPABASE_MODULE_URL);
  await assert.rejects(() => loadSupabaseModule({ importer: async () => { throw new Error('404'); }, timeoutMs: 25 }), /404/);
  await assert.rejects(() => loadSupabaseModule({ importer: () => new Promise(() => {}), timeoutMs: 15 }), /timeout/);
});

test('la regressione 3.4.3 è rimossa: nessun import statico del pin inesistente', () => {
  assert.doesNotMatch(client, /^import[^\n]+cdn\.jsdelivr/m);
  assert.doesNotMatch(client, /@supabase\/supabase-js@2\.119\.2/);
  assert.equal(SUPABASE_MODULE_URL, 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  assert.match(client, /loadSupabaseModule/);
});

test('entry point protegge anche errori di caricamento modulo prima di initialize', () => {
  assert.match(entry, /await import\('\.\/app\.js\?v=3\.4\.3\.1'\)/);
  assert.match(entry, /BOOTSTRAP_WATCHDOG_MS = 15000/);
  assert.match(entry, /forceLoginFallback/);
  assert.match(entry, /catch \(error\)/);
  assert.match(entry, /finally/);
});

test('runtime mostra Home dalla cache prima delle query remote e ha un fallback finale', () => {
  const load = app.slice(app.indexOf('async function loadApplication'), app.indexOf('function ensureApplicationLoaded'));
  assert.match(load, /loadLocalCache\(\)/);
  assert.match(load, /loadProjectCache\(\)/);
  assert.match(load, /revealApplicationShell\(\)/);
  assert.ok(load.indexOf('revealApplicationShell()') < load.indexOf('fetchProfile()'));
  assert.match(load, /INITIAL_DATA_TIMEOUT_MS/);
  const init = app.slice(app.indexOf('async function initialize'), app.indexOf('function bindEvents'));
  assert.match(init, /settleInitialSession/);
  assert.match(init, /onUnauthenticated:[\s\S]*if \(!state\.user\) showAuth\(\)/);
  assert.match(init, /finally/);
  assert.match(init, /if \(!\$\("#loading-view"\)\.hidden\)/);
});

test('worker e index forzano la shell correttiva senza dipendere dagli asset opzionali', () => {
  assert.match(html, /data-build="3\.4\.3\.1"/);
  assert.match(html, /src\/app\.v3\.4\.3\.1\.mjs/);
  assert.match(worker, /chrono-flow-v3\.4\.3\.1-bootstrap-recovery/);
  assert.match(worker, /CORE_SHELL/);
  assert.match(worker, /Promise\.allSettled\(optional/);
  assert.match(worker, /bootstrap-session\.v3\.4\.3\.1\.mjs/);
  assert.match(worker, /supabase-loader\.v3\.4\.3\.1\.mjs/);
});

test('le funzioni stabilizzate 3.4.2 restano intatte', () => {
  assert.match(app, /content\.hidden = !ready/);
  const renderToday = app.slice(app.indexOf('function renderToday()'), app.indexOf('function allocationBalanceCopy'));
  assert.doesNotMatch(renderToday, /saveDay\(/);
  assert.match(app, /#edit-today-times"\)\.addEventListener\("click", \(\) => openDayDialog\(isoDateLocal\(\), \{ focusTimes: true \}\)\)/);
  const openAllocation = app.slice(app.indexOf('function openAllocationDialog'), app.indexOf('function minutesFromTimeRange'));
  assert.match(openAllocation, /resetAllocationDialogState\(\)/);
  assert.doesNotMatch(openAllocation, /preferredProjectId|recentProjectIds/);
  assert.match(app, /#add-today-allocation"\)\.addEventListener\("click", \(\) => openAllocationDialog\(isoDateLocal\(\)\)\)/);
  assert.match(app, /#add-day-allocation"\)\.addEventListener\("click", \(\) => openAllocationDialog\(\$\("#day-date"\)\.value\)\)/);
});
