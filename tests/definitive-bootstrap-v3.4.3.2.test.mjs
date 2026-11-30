import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [html, app, client, entry, worker, recovery] = await Promise.all([
  read('index.html'), read('src/app.js'), read('src/supabase-client.v3.0.3.mjs'),
  read('src/app.v3.4.3.2.mjs'), read('sw.v3.4.3.2.js'), read('bootstrap-recovery.html')
]);

test('il percorso auth torna alla baseline 3.4.2 realmente funzionante', () => {
  assert.match(app, /import \{ supabase, hasSupabaseConfig \} from "\.\/supabase-client\.v3\.0\.3\.mjs"/);
  assert.match(client, /import \{ createClient \} from 'https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2\/\+esm'/);
  assert.doesNotMatch(client, /2\.119\.2|getConfiguredSupabaseClient|loadSupabaseModule/);
  const init = app.slice(app.indexOf('async function initialize()'), app.indexOf('function bindEvents()'));
  assert.match(init, /bindEvents\(\);[\s\S]*setupInstallExperience\(\)/);
  assert.match(init, /state\.supabase = supabase/);
  assert.match(init, /onAuthStateChange/);
  assert.match(init, /if \(event === "INITIAL_SESSION"\) return/);
  assert.match(init, /const \{ data, error \} = await state\.supabase\.auth\.getSession\(\)/);
  assert.match(init, /if \(data\?\.session\?\.user\) await loadApplication\(data\.session\.user\);[\s\S]*else showAuth\(\)/);
});

test('entry point replica la struttura semplice 3.4.2 senza top-level await', () => {
  assert.match(entry, /^\/\/[^\n]+\n\/\/[^\n]+\nimport '\.\/app\.js\?v=3\.4\.3\.2';\n$/);
  assert.doesNotMatch(entry, /await|try\s*\{|Promise/);
  assert.match(html, /<script type="module" src="src\/app\.v3\.4\.3\.2\.mjs"><\/script>/);
});

test('fail-safe UI è inline classic e quindi indipendente dal grafo moduli e dal MIME .mjs', () => {
  const failSafePosition = html.indexOf("window.__chronoFlowBootstrapRecover");
  const modulePosition = html.indexOf('<script type="module"');
  assert.ok(failSafePosition > 0 && failSafePosition < modulePosition);
  assert.match(html, /window\.setTimeout\(function \(\) \{[\s\S]*recover\(/);
  assert.match(html, /12000/);
  assert.match(html, /window\.addEventListener\('error'/);
  assert.match(html, /window\.addEventListener\('unhandledrejection'/);
  assert.match(html, /<script nomodule>/);
  assert.match(html, /id="bootstrap-reset"/);
});

test('il fail-safe rende visibile un errore recuperabile anche senza eseguire alcun modulo', () => {
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
  const source = scripts.find((script) => script.includes('__chronoFlowBootstrapRecover'));
  assert.ok(source);
  const nodes = new Map([
    ['loading-view', { hidden: false }], ['bootstrap-recovery', { hidden: true }],
    ['bootstrap-retry', { addEventListener() {} }], ['bootstrap-reset', { addEventListener() {} }],
    ['auth-view', { hidden: true }], ['app-shell', { hidden: true }],
    ['configuration-view', { hidden: true }], ['bootstrap-recovery-message', { textContent: '' }]
  ]);
  const context = {
    document: { getElementById: (id) => nodes.get(id) || null },
    window: { addEventListener() {}, location: { href: 'https://example.test/', replace() {} }, setTimeout: (fn) => { fn(); return 1; } },
    navigator: {}, Promise, URL, Date,
    MutationObserver: undefined
  };
  context.window.window = context.window;
  vm.runInNewContext(source, context);
  assert.equal(nodes.get('loading-view').hidden, true);
  assert.equal(nodes.get('bootstrap-recovery').hidden, false);
});

test('service worker nuovo è registrato anche dal fail-safe e tollera asset opzionali', () => {
  assert.match(html, /serviceWorker\.register\('\.\/sw\.v3\.4\.3\.2\.js'/);
  assert.match(app, /register\("\.\/sw\.v3\.4\.3\.2\.js"/);
  assert.match(worker, /chrono-flow-v3\.4\.3\.2-definitive-bootstrap/);
  assert.match(worker, /CORE_SHELL/);
  assert.match(worker, /Promise\.allSettled\(optional/);
  assert.match(worker, /src\/app\.v3\.4\.3\.2\.mjs/);
  assert.match(worker, /notification-center\.v3\.4\.3\.2\.mjs/);
});

test('pagina di recovery è classic-only e non cancella localStorage', () => {
  assert.doesNotMatch(recovery, /type="module"|\.mjs/);
  assert.match(recovery, /getRegistrations/);
  assert.match(recovery, /caches\.delete/);
  assert.doesNotMatch(recovery, /localStorage\.(?:clear|removeItem)/);
});

test('le funzioni stabilizzate 3.4.2 restano intatte', () => {
  const renderToday = app.slice(app.indexOf('function renderToday()'), app.indexOf('function allocationBalanceCopy'));
  assert.doesNotMatch(renderToday, /saveDay\(/);
  assert.match(app, /#edit-today-times"\)\.addEventListener\("click", \(\) => openDayDialog\(isoDateLocal\(\), \{ focusTimes: true \}\)\)/);
  const openAllocation = app.slice(app.indexOf('function openAllocationDialog'), app.indexOf('function minutesFromTimeRange'));
  assert.match(openAllocation, /resetAllocationDialogState\(\)/);
  assert.doesNotMatch(openAllocation, /preferredProjectId|recentProjectIds/);
  assert.match(app, /#add-today-allocation"\)\.addEventListener\("click", \(\) => openAllocationDialog\(isoDateLocal\(\)\)\)/);
  assert.match(app, /#add-day-allocation"\)\.addEventListener\("click", \(\) => openAllocationDialog\(\$\("#day-date"\)\.value\)\)/);
});
