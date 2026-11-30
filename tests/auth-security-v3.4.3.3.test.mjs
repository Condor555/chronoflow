import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [html, app, client, worker] = await Promise.all([
  read('index.html'), read('src/app.js'), read('src/supabase-client.v3.0.3.mjs'), read('sw.v3.4.3.3.js')
]);

function extractFunction(source, name, nextName) {
  return source.slice(source.indexOf(`async function ${name}`), source.indexOf(`function ${nextName}`, source.indexOf(`async function ${name}`)));
}

function authHarness({ mode = 'login', online = true, result, rejection } = {}) {
  const calls = [];
  const elements = {
    '#auth-error': { hidden: false, textContent: '', focus() { this.focused = true; } },
    '#email': { value: 'user@example.test' },
    '#password': { value: 'not-a-real-password' },
    '#display-name': { value: 'Example User' },
    '#auth-submit': { disabled: false, textContent: '' }
  };
  const auth = {
    async signInWithPassword(payload) {
      calls.push(['signInWithPassword', payload]);
      if (rejection) throw rejection;
      return result || { data: { session: { user: { id: 'valid-user' } } }, error: null };
    },
    async signUp(payload) { calls.push(['signUp', payload]); return result || { data: { session: null }, error: null }; }
  };
  const context = {
    state: { authMode: mode, supabase: { auth } },
    navigator: { onLine: online },
    $: (selector) => elements[selector],
    friendlyError: (error) => /invalid login credentials/i.test(String(error?.message || error)) ? 'Email o password non corretti.' : 'Operazione non riuscita. Riprova.',
    showToast: (message) => calls.push(['toast', message]),
    switchAuthMode: (next) => { context.state.authMode = next; },
    console
  };
  const source = extractFunction(app, 'handleAuthSubmit', 'registerServiceWorker');
  vm.runInNewContext(`${source}; this.handler = handleAuthSubmit;`, context);
  const event = { prevented: false, preventDefault() { this.prevented = true; }, currentTarget: { reportValidity: () => true } };
  return { context, event, elements, calls };
}

test('la causa del bootstrap GitHub Pages è corretta: config è /chronoflow/src/config.js', () => {
  assert.match(client, /import \* as config from '\.\/config\.js'/);
  assert.doesNotMatch(client, /from '\.\.\/config\.js'/);
  assert.match(worker, /\.\/src\/config\.js\?v=3\.4\.3\.3/);
});

test('il form non possiede campi serializzabili e un guard classic intercetta sempre submit', () => {
  const form = html.slice(html.indexOf('<form id="auth-form"'), html.indexOf('</form>', html.indexOf('<form id="auth-form"')));
  assert.match(form, /method="post"/);
  assert.doesNotMatch(form, /name="(?:email|password|display-name)"/);
  assert.match(html, /document\.addEventListener\('submit'[\s\S]*event\.preventDefault\(\)/);
  assert.match(html, /window\.__chronoFlowAuthReady = false/);
  assert.match(html, /id="auth-submit"[^>]*disabled/);
});

test('la query string viene sanificata prima di caricare risorse o moduli', () => {
  const sanitizer = html.indexOf("['email', 'password', 'display-name']");
  const stylesheet = html.indexOf('<link rel="stylesheet"');
  const module = html.indexOf('<script type="module"');
  assert.ok(sanitizer > 0 && sanitizer < stylesheet && sanitizer < module);
  assert.match(html, /history\.replaceState/);
  assert.match(html, /<meta name="referrer" content="no-referrer">/);

  const source = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]).find((script) => script.includes("['email', 'password', 'display-name']"));
  let finalUrl = '';
  const context = {
    window: { location: { href: 'https://example.test/chronoflow/?email=user%40example.test&password=secret&display-name=x&keep=1' }, __chronoFlowAuthReady: false },
    history: { replaceState(_a, _b, value) { finalUrl = value; } },
    document: { title: 'Chrono Flow', addEventListener() {}, getElementById() { return null; } },
    URL
  };
  vm.runInNewContext(source, context);
  assert.equal(finalUrl, '/chronoflow/?keep=1');
  assert.doesNotMatch(finalUrl, /email|password|display-name|secret/);
});

test('login online valido chiama davvero signInWithPassword senza navigazione', async () => {
  const h = authHarness();
  await h.context.handler(h.event);
  assert.equal(h.event.prevented, true);
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0][0], 'signInWithPassword');
  assert.equal(JSON.stringify(h.calls[0][1]), JSON.stringify({ email: 'user@example.test', password: 'not-a-real-password' }));
  assert.equal(h.elements['#password'].value, '');
  assert.equal(h.elements['#auth-submit'].disabled, false);
});

test('credenziali errate restano nella UI e non diventano un bootstrap error', async () => {
  const h = authHarness({ result: { data: { session: null }, error: new Error('Invalid login credentials') } });
  await h.context.handler(h.event);
  assert.equal(h.elements['#auth-error'].textContent, 'Email o password non corretti.');
  assert.equal(h.elements['#auth-error'].hidden, false);
  assert.doesNotMatch(h.elements['#auth-error'].textContent, /Avvio non completato/);
});

test('offline reale non chiama Supabase e mostra un messaggio specifico', async () => {
  const h = authHarness({ online: false });
  await h.context.handler(h.event);
  assert.equal(h.calls.length, 0);
  assert.match(h.elements['#auth-error'].textContent, /Connessione assente/);
  assert.equal(h.elements['#auth-submit'].disabled, false);
});

test('errore rete Supabase online è distinto dall’offline e dal bootstrap', async () => {
  const h = authHarness({ online: true, rejection: new Error('Failed to fetch') });
  await h.context.handler(h.event);
  assert.match(h.elements['#auth-error'].textContent, /richiesta a Supabase non è riuscita/);
  assert.doesNotMatch(h.elements['#auth-error'].textContent, /Avvio non completato|Connessione assente/);
});

test('il client viene assegnato prima che il submit venga abilitato', () => {
  const initialize = app.slice(app.indexOf('async function initialize()'), app.indexOf('function bindEvents()'));
  assert.ok(initialize.indexOf('state.supabase = supabase') < initialize.indexOf('window.__chronoFlowAuthReady = true'));
  assert.ok(initialize.indexOf('window.__chronoFlowAuthReady = true') < initialize.indexOf('$("#auth-submit").disabled = false'));
});

test('nessun log o analytics riceve email o password', () => {
  const authHandler = extractFunction(app, 'handleAuthSubmit', 'registerServiceWorker');
  assert.doesNotMatch(authHandler, /console\.|analytics|gtag|sendBeacon|fetch\s*\(/);
  assert.doesNotMatch(html, /name="password"|name="email"/);
});
