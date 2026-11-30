import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [app, html, css, sharingView, supabaseClient, worker, pkg] = await Promise.all([
  read('src/app.js'),
  read('index.html'),
  read('styles.css'),
  read('src/calendar-sharing-view.v3.0.5.mjs'),
  read('src/supabase-client.v3.0.3.mjs'),
  read('sw.v3.4.3.js'),
  read('package.json')
]);

test('la coda giornate termina solo dopo la proiezione del calendario condiviso', () => {
  const flush = app.slice(app.indexOf('async function flushQueue()'), app.indexOf('function fillChildSelect'));
  assert.match(flush, /await deleteProjectionForDay\(operation\.work_date\)/);
  assert.match(flush, /await syncProjectionForDay\(normalizeDay\(operation\.payload\)\)/);
  assert.match(flush, /remaining\.push\(operation\)/);
  assert.match(app, /const service = await calendarSharingService\(\)/);
});

test('la coda commesse si sincronizza anche con la funzione UI disattivata', () => {
  const flush = app.slice(app.indexOf('async function flushProjectQueue()'), app.indexOf('function childInstitutes'));
  assert.doesNotMatch(flush.split('\n').slice(0, 8).join('\n'), /projectsEnabled\(\)/);
  assert.match(flush, /retrySupabase/);
  assert.match(flush, /return \{ synced, remaining: remaining\.length \}/);
});

test('logout sincronizza entrambe le code e protegge i dati pendenti', () => {
  assert.match(app, /Promise\.allSettled\(\[flushQueue\(\), flushProjectQueue\(\)\]\)/);
  assert.match(app, /showPendingSignOutDialog\(remaining/);
  assert.match(html, /id="sign-out-dialog"/);
  assert.match(html, /id="sign-out-remove-data"/);
  for (const key of ['chrono-flow:v2:days:', 'chrono-flow:v2:queue:', 'chrono-flow:v3:projects:', 'chrono-flow:v3:project-queue:']) {
    assert.match(app, new RegExp(key.replaceAll(':', '\\:')));
  }
});

test('Supabase usa una versione esatta verificata', () => {
  assert.match(supabaseClient, /@supabase\/supabase-js@2\.119\.2\/\+esm/);
  assert.doesNotMatch(supabaseClient, /@supabase\/supabase-js@2\/\+esm/);
});

test('tab calendario completano il pattern ARIA e il roving tabindex', () => {
  assert.match(html, /calendar-scope-mine[^>]*tabindex="0"[^>]*aria-selected="true"[^>]*aria-controls="calendar-personal-panel"/);
  assert.match(html, /calendar-scope-shared[^>]*tabindex="-1"[^>]*aria-selected="false"[^>]*aria-controls="calendar-shared-panel"/);
  assert.match(app, /\["ArrowLeft", "ArrowRight", "Home", "End"\]/);
  assert.match(sharingView, /aria-controls="sharing-panel"/);
  assert.match(sharingView, /tabindex="\$\{active \? '0' : '-1'\}"/);
  assert.match(sharingView, /restoreFocus\(focusLocator\)/);
});

test('toast viene annunciato una sola volta e le azioni non scadono', () => {
  const toastMarkup = html.slice(html.indexOf('<div id="toast"'), html.indexOf('<script type="module"'));
  assert.doesNotMatch(toastMarkup.split('</div>')[0], /aria-live/);
  assert.match(html, /id="live-region"[^>]*aria-live="polite"[^>]*aria-atomic="true"/);
  const showToast = app.slice(app.indexOf('function showToast'), app.indexOf('function friendlyError'));
  assert.match(showToast, /if \(!state\.undo\) state\.toastTimer/);
  assert.match(html, /id="toast-dismiss"/);
});

test('hardening responsive corregge le cause senza nascondere overflow globale', () => {
  assert.match(css, /Chrono Flow 3\.4\.3/);
  assert.match(css, /overflow-wrap:\s*anywhere/);
  assert.match(css, /flex-wrap:\s*wrap/);
  assert.match(css, /max-width:\s*calc\(100dvw/);
  assert.match(css, /@media \(max-width:\s*320px\)/);
  assert.doesNotMatch(css, /body\s*\{[^}]*overflow-x:\s*hidden/s);
});

test('rete, errori e reduced motion hanno fallback espliciti', () => {
  assert.match(app, /function withTimeout/);
  assert.match(app, /async function retryNetwork/);
  assert.match(app, /Operazione non riuscita\. Riprova\./);
  assert.match(app, /preferredScrollBehavior\(\)/);
  assert.match(app, /visualViewport\?\.addEventListener\("resize"/);
  assert.match(css, /--visual-viewport-height/);
  assert.match(sharingView, /Promise\.allSettled/);
});

test('shell, worker e package sono allineati alla 3.4.3', () => {
  assert.equal(JSON.parse(pkg).version, '3.4.3');
  assert.match(html, /data-build="3\.4\.3"/);
  assert.match(html, /styles\.css\?v=3\.4\.3/);
  assert.match(html, /src\/app\.v3\.4\.3\.mjs/);
  assert.match(app, /register\("\.\/sw\.v3\.4\.3\.js"/);
  assert.match(worker, /chrono-flow-v3\.4\.3-hardening/);
  assert.match(worker, /src\/app\.v3\.4\.3\.mjs/);
});
