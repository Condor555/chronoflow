import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import vm from 'node:vm';

const root = new URL('..', import.meta.url).pathname;
const index = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const app = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json' };

async function startPagesServer({ missing = '' } = {}) {
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    if (!url.pathname.startsWith('/chronoflow/')) { response.writeHead(404).end('not found'); return; }
    const relative = decodeURIComponent(url.pathname.slice('/chronoflow/'.length)) || 'index.html';
    if (relative === missing) { response.writeHead(404, { 'content-type': 'text/html' }).end('<h1>404</h1>'); return; }
    if (relative === 'src/config.js') {
      response.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' });
      response.end("export const SUPABASE_URL='https://example.supabase.co'; export const SUPABASE_PUBLISHABLE_KEY='publishable-test';");
      return;
    }
    const safe = normalize(relative).replace(/^(\.\.[/\\])+/, '');
    try {
      const body = await readFile(join(root, safe));
      response.writeHead(200, { 'content-type': mime[extname(safe)] || 'application/octet-stream', 'cache-control': 'no-store' });
      response.end(body);
    } catch {
      response.writeHead(404, { 'content-type': 'text/html' }).end('<h1>404</h1>');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  return { base: `http://127.0.0.1:${port}/chronoflow/`, close: () => new Promise((resolve) => server.close(resolve)) };
}

function recoveryScript() {
  return [...index.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]).find((source) => source.includes('requiredAssets'));
}

function response(body, { status = 200, type = 'text/javascript', url = '' } = {}) {
  return { ok: status >= 200 && status < 300, status, url, headers: { get: (name) => name.toLowerCase() === 'content-type' ? type : null }, text: async () => body };
}

async function recoveryHarness(base, { breakAsset = '' } = {}) {
  const handlers = {};
  const nodes = new Map();
  for (const id of ['loading-view','bootstrap-recovery','bootstrap-retry','bootstrap-reset','bootstrap-diagnostics','bootstrap-diagnostics-panel','bootstrap-recovery-message','auth-view','app-shell','configuration-view']) {
    nodes.set(id, { hidden: id !== 'loading-view', textContent: '', open: false, disabled: false, addEventListener(type, fn) { handlers[`${id}:${type}`] = fn; } });
  }
  const replacements = [];
  let unregisterCount = 0;
  const deleted = [];
  const fetchImpl = async (input, options) => {
    const url = String(input);
    if (url.includes('cdn.jsdelivr.net')) return response('export const createClient=()=>({});', { url, type: 'text/javascript' });
    if (breakAsset && url.includes(breakAsset)) return response('<h1>404</h1>', { status: 404, url, type: 'text/html' });
    const result = await fetch(url, options);
    return result;
  };
  const window = {
    location: { href: base, replace: (url) => replacements.push(String(url)) },
    addEventListener() {},
    setTimeout: () => 1,
    clearTimeout() {},
    MutationObserver: undefined
  };
  const cacheApi = { keys: async () => ['chrono-flow-v3.4.3.2-definitive-bootstrap','other-cache'], delete: async (key) => { deleted.push(key); return true; } };
  const context = {
    window, document: { baseURI: base, title: 'Chrono Flow', getElementById: (id) => nodes.get(id) || null },
    navigator: { serviceWorker: { controller: { scriptURL: `${base}sw.v3.4.3.2.js` }, register: async () => ({}), getRegistrations: async () => [{ unregister: async () => { unregisterCount += 1; return true; } }] } },
    caches: cacheApi,
    fetch: fetchImpl, URL, Date, Promise, history: { replaceState() {} }, console,
    MutationObserver: undefined
  };
  window.window = window;
  window.caches = cacheApi;
  vm.runInNewContext(recoveryScript(), context);
  const flush = async () => {
    for (let i = 0; i < 120; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      if (!nodes.get('bootstrap-retry').disabled && !nodes.get('bootstrap-reset').disabled
          && !nodes.get('bootstrap-diagnostics').textContent.includes('Verifica asset…')) return;
    }
  };
  return { handlers, nodes, replacements, flush, get unregisterCount() { return unregisterCount; }, deleted };
}

function initializeHarness(session) {
  const transitions = [];
  let authCallback;
  const elements = new Map([
    ['#loading-view',{ hidden:false }], ['#configuration-view',{ hidden:true }], ['#auth-submit',{ disabled:true }]
  ]);
  const auth = {
    onAuthStateChange(callback) { authCallback = callback; return { data: { subscription: { unsubscribe() {} } } }; },
    async getSession() { return { data: { session }, error: null }; }
  };
  const context = {
    configured: true, supabase: { auth }, state: { supabase:null, user:null, authMode:'login' },
    bindEvents() {}, setupInstallExperience() {}, $: (selector) => elements.get(selector) || { hidden:true, disabled:false },
    switchAuthMode() {}, showAuth() { transitions.push('login'); elements.get('#loading-view').hidden=true; },
    async loadApplication(user) { transitions.push(`home:${user.id}`); context.state.user=user; elements.get('#loading-view').hidden=true; },
    registerServiceWorker() {}, syncHomeClock() {}, syncAnnualSettingsYearAfterRollover() {}, refreshTodayFromCloud: async()=>{}, refreshCalendarInvitationInbox() {}, reconcileExitReminderOnResume() {}, handleNotificationDeepLink() {}, homeClock:{stop(){}}, showScreen(){}, showToast(){},
    document:{ hidden:false, addEventListener(){} }, window:{ addEventListener(){}, setTimeout:(fn)=>fn(), __chronoFlowAuthReady:false }, console
  };
  const source = app.slice(app.indexOf('async function initialize()'), app.indexOf('function bindEvents()'));
  vm.runInNewContext(`${source}; this.initialize = initialize;`, context);
  return { context, transitions, elements, get authCallback(){return authCallback;} };
}

test('GitHub Pages /chronoflow/ serves exact paths, case and MIME for the complete local graph', async () => {
  const pages = await startPagesServer();
  try {
    const paths = ['index.html','styles.css?v=3.4.3.3','src/app.v3.4.3.3.mjs','src/app.js?v=3.4.3.3','src/config.js?v=3.4.3.3','src/supabase-client.v3.0.3.mjs','sw.v3.4.3.3.js','bootstrap-recovery.html'];
    for (const path of paths) {
      const result = await fetch(new URL(path, pages.base));
      assert.equal(result.status, 200, path);
      const type = result.headers.get('content-type') || '';
      if (/\.(?:m?js)(?:\?|$)/.test(path)) assert.match(type, /javascript/);
      if (/\.html/.test(path)) assert.match(type, /text\/html/);
    }

    const visited = new Set();
    const crawl = async (url) => {
      if (visited.has(url)) return;
      visited.add(url);
      const result = await fetch(url, { cache: 'no-store' });
      assert.equal(result.status, 200, url);
      assert.match(result.headers.get('content-type') || '', /javascript/, url);
      const source = await result.text();
      const imports = [...source.matchAll(/\b(?:from|import)\s*(?:\(\s*)?["']([^"']+)["']/g)].map((match) => match[1]);
      for (const specifier of imports) {
        if (!specifier.startsWith('.')) continue;
        const child = new URL(specifier, url);
        assert.ok(child.pathname.startsWith('/chronoflow/'), child.pathname);
        await crawl(child.toString());
      }
    };
    await crawl(new URL('src/app.v3.4.3.3.mjs', pages.base).toString());
    assert.ok(visited.size >= 15, `module graph troppo piccolo: ${visited.size}`);
  } finally { await pages.close(); }
});

test('click Riprova leaves recovery when assets are valid', async () => {
  const pages = await startPagesServer();
  try {
    const h = await recoveryHarness(pages.base);
    h.nodes.get('loading-view').hidden = false;
    h.handlers['bootstrap-retry:click']();
    await h.flush();
    assert.equal(h.replacements.length, 1);
    assert.match(h.replacements[0], /\/chronoflow\/index\.html\?bootstrap=/);
  } finally { await pages.close(); }
});

test('click Aggiorna copia unregisters worker, deletes only Chrono Flow cache and exits recovery', async () => {
  const pages = await startPagesServer();
  try {
    const h = await recoveryHarness(pages.base);
    h.handlers['bootstrap-reset:click']();
    await h.flush();
    assert.equal(h.unregisterCount, 1);
    assert.deepEqual(h.deleted, ['chrono-flow-v3.4.3.2-definitive-bootstrap']);
    assert.equal(h.replacements.length, 1);
    assert.match(h.replacements[0], /bootstrap-recovery=/);
  } finally { await pages.close(); }
});

test('broken deploy does not loop: recovery shows exact failing asset and does not redirect', async () => {
  const pages = await startPagesServer({ missing:'src/config.js' });
  try {
    const h = await recoveryHarness(pages.base, { breakAsset:'src/config.js' });
    h.handlers['bootstrap-retry:click']();
    await h.flush();
    assert.equal(h.replacements.length, 0);
    assert.match(h.nodes.get('bootstrap-diagnostics').textContent, /FAIL \.\/src\/config\.js/);
    assert.match(h.nodes.get('bootstrap-diagnostics').textContent, /404/);
    assert.equal(h.nodes.get('bootstrap-diagnostics-panel').open, true);
  } finally { await pages.close(); }
});

test('sessione valida arriva a Home e sessione assente arriva a Login senza watchdog', async () => {
  const authenticated = initializeHarness({ user:{ id:'existing-session' } });
  await authenticated.context.initialize();
  assert.deepEqual(authenticated.transitions, ['home:existing-session']);
  assert.equal(authenticated.elements.get('#loading-view').hidden, true);

  const anonymous = initializeHarness(null);
  await anonymous.context.initialize();
  assert.deepEqual(anonymous.transitions, ['login']);
  assert.equal(anonymous.elements.get('#loading-view').hidden, true);
});

test('logout torna a Login e conserva il client per il login successivo', async () => {
  const authenticated = initializeHarness({ user:{ id:'existing-session' } });
  await authenticated.context.initialize();
  authenticated.authCallback('SIGNED_OUT', null);
  assert.deepEqual(authenticated.transitions, ['home:existing-session', 'login']);
  const showAuthSource = app.slice(app.indexOf('function showAuth()'), app.indexOf('function switchAuthMode'));
  assert.doesNotMatch(showAuthSource, /state\.supabase\s*=\s*null/);
  assert.equal(authenticated.context.state.supabase?.auth != null, true);
});
