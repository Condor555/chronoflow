import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  selectedHomeModeForToday
} from '../src/day-source-of-truth.mjs';

const [html, app, worker, pkg] = await Promise.all([
  readFile(new URL('../index.html', import.meta.url), 'utf8'),
  readFile(new URL('../src/app.js', import.meta.url), 'utf8'),
  readFile(new URL('../sw.v3.4.2.js', import.meta.url), 'utf8'),
  readFile(new URL('../package.json', import.meta.url), 'utf8')
]);

const TODAY = '2026-11-30';

test('la Home non considera una semplice pianificazione come scelta giornaliera', () => {
  assert.equal(selectedHomeModeForToday(null), null);
  assert.equal(selectedHomeModeForToday({ work_date: TODAY, planned_type: 'office', actual_type: null, events: [] }), null);
  assert.equal(selectedHomeModeForToday({ work_date: TODAY, planned_type: 'smart', actual_type: null, events: [] }), null);
});

test('la scelta esplicita o una timbratura storica rendono utilizzabile la giornata', () => {
  assert.equal(selectedHomeModeForToday({ work_date: TODAY, planned_type: 'office', actual_type: 'smart', events: [] }), 'smart');
  assert.equal(selectedHomeModeForToday({ work_date: TODAY, planned_type: 'travel', actual_type: null, events: [{ type: 'entry', at: `${TODAY}T08:00:00.000Z` }] }), 'travel');
});

test('la Home parte senza modalità preselezionata e sblocca i contenuti solo dopo la scelta', () => {
  assert.match(html, /<legend>Da dove lavori oggi\?<\/legend>/);
  const options = [...html.matchAll(/class="location-option"[^>]*aria-pressed="([^"]+)"/g)];
  assert.equal(options.length, 3);
  assert.deepEqual(options.map((match) => match[1]), ['false', 'false', 'false']);
  assert.match(html, /id="today-work-content" hidden/);
  assert.match(app, /content\.hidden = !ready/);

  const renderToday = app.slice(app.indexOf('function renderToday()'), app.indexOf('function allocationBalanceCopy'));
  assert.doesNotMatch(renderToday, /saveDay\(/);
});

test('dalla Home si apre direttamente la modifica di ingresso, pausa e uscita', () => {
  assert.match(html, /id="edit-today-times"[^>]*>Modifica ingresso, pausa e uscita<\/button>/);
  assert.match(app, /#edit-today-times"\)\.addEventListener\("click", \(\) => openDayDialog\(isoDateLocal\(\), \{ focusTimes: true \}\)\)/);
  assert.match(app, /#day-times-field"\)\.scrollIntoView/);
});

test('Registra attività non preseleziona commesse predefinite o recenti', () => {
  const openAllocation = app.slice(app.indexOf('function openAllocationDialog'), app.indexOf('function minutesFromTimeRange'));
  assert.match(openAllocation, /allocationDialogSeed\(\{[\s\S]*allocationId/);
  assert.match(openAllocation, /resetAllocationDialogState\(\)/);
  assert.match(openAllocation, /new Set\(seed\.selectedProjectIds\)/);
  assert.doesNotMatch(openAllocation, /preferredProjectId|recentProjectIds/);
});

test('la shell 3.4.2 usa entry point e service worker immutabili', () => {
  assert.equal(JSON.parse(pkg).version, '3.4.2');
  assert.match(html, /data-build="3\.4\.2"/);
  assert.match(html, /src\/app\.v3\.4\.2\.mjs/);
  assert.match(worker, /chrono-flow-v3\.4\.2-allocation-modal-reset/);
  assert.match(worker, /styles\.css\?v=3\.4\.2/);
});
