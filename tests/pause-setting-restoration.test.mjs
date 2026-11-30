import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  calculateDayWithBreakPolicy,
  forecastExit,
  normalizeBreakStartTime
} from '../src/calculations.mjs';

process.env.TZ = 'Europe/Rome';
const [app, html, css] = await Promise.all([
  readFile(new URL('../src/app.js', import.meta.url), 'utf8'),
  readFile(new URL('../index.html', import.meta.url), 'utf8'),
  readFile(new URL('../styles.css', import.meta.url), 'utf8')
]);
const at = (time) => `2026-11-30T${time}:00+01:00`;

test('Impostazioni espone un solo campo accessibile per l’orario pausa pranzo', () => {
  assert.equal((html.match(/id="automatic-break-time"/g) || []).length, 1);
  assert.match(html, /<label for="automatic-break-time">Orario di inizio pausa pranzo<\/label>/);
  assert.match(html, /id="automatic-break-time"[^>]*inputmode="numeric"[^>]*pattern="\(\?:\[01\]\?\[0-9\]\|2\[0-3\]\)\(\?::\[0-5\]\[0-9\]\)\?"/);
  assert.match(html, /aria-describedby="automatic-break-time-hint automatic-break-policy-hint"/);
  assert.match(html, /Puoi scrivere[\s\S]*13[\s\S]*13:00[\s\S]*14/);
});

test('parser accetta ore intere e HH:MM e mantiene fallback 13:00', () => {
  assert.equal(normalizeBreakStartTime('13'), '13:00');
  assert.equal(normalizeBreakStartTime('13:00'), '13:00');
  assert.equal(normalizeBreakStartTime('14'), '14:00');
  assert.equal(normalizeBreakStartTime('9'), '09:00');
  assert.equal(normalizeBreakStartTime('9:30'), '09:30');
  assert.equal(normalizeBreakStartTime('24'), '13:00');
  assert.equal(normalizeBreakStartTime('13:60'), '13:00');
});

test('il valore viene normalizzato, caricato e salvato in family_settings', () => {
  assert.match(app, /automatic_break_time: normalizeClockTime\(input\.automatic_break_time\)/);
  assert.match(app, /function automaticBreakTime\(\)[\s\S]*automatic_break_time/);
  assert.match(app, /#automatic-break-time"\)\.value = automaticBreakTime\(\)/);
  assert.match(app, /#automatic-break-time"\)\.addEventListener\("blur"[\s\S]*field\.value = normalized/);
  assert.match(app, /familySettings\.automatic_break_time = normalizeClockTime\(\$\("#automatic-break-time"\)\.value\)/);
});

test('calculateTrackedDay usa realmente l’orario salvato', () => {
  const tracked = app.slice(app.indexOf('function calculateTrackedDay'), app.indexOf('function smartAutoExitPolicy'));
  assert.match(tracked, /calculateDayWithPolicies\([\s\S]*automaticBreakTime\(\)/);
});

test('pausa configurata 12:45–13:15 arresta il netto e poi lo riavvia', () => {
  const events = [{ type: 'entry', at: at('08:43') }];
  const before = calculateDayWithBreakPolicy(events, 456, 10, 30, new Date(at('12:45')), '12:45');
  const during = calculateDayWithBreakPolicy(events, 456, 10, 30, new Date(at('13:00')), '12:45');
  const end = calculateDayWithBreakPolicy(events, 456, 10, 30, new Date(at('13:15')), '12:45');
  const resumed = calculateDayWithBreakPolicy(events, 456, 10, 30, new Date(at('13:17')), '12:45');
  assert.equal(before.workedMinutes, 242);
  assert.equal(during.workedMinutes, 242);
  assert.equal(end.workedMinutes, 242);
  assert.equal(resumed.workedMinutes, 244);
  assert.equal(during.automaticPauseActive, true);
  assert.equal(end.automaticPauseActive, false);
});

test('pausa manuale sostituisce l’automatica senza doppio conteggio', () => {
  const events = [
    { type: 'entry', at: at('08:43') },
    { type: 'pause', at: at('12:40') },
    { type: 'resume', at: at('13:10') }
  ];
  const result = calculateDayWithBreakPolicy(events, 456, 10, 30, new Date(at('13:20')), '12:45');
  assert.equal(result.pausedMinutes, 30);
  assert.equal(result.defaultBreakAppliedSeconds, 0);
  assert.equal(result.breakSource, 'manual');
});

test('uscita prevista continua a includere la durata pausa configurata', () => {
  const entry = [{ type: 'entry', at: at('08:43') }];
  const exit = forecastExit(entry, 456, 30, new Date(at('09:00')));
  assert.equal(exit.toISOString(), new Date(at('16:49')).toISOString());
  assert.match(app, /forecastExit\(day\.events, state\.profile\.target_minutes, breakForType\(state\.profile, effectiveType\), now\)/);
});

test('Home blocca una seconda pausa durante/dopo la pausa configurata', () => {
  assert.match(app, /function automaticPauseWindow/);
  assert.match(app, /primary\.disabled = effectiveType === "absence" \|\| manualPauseUnavailable \|\| manualPauseCompleted/);
  assert.match(app, /Pausa automatica in corso/);
  assert.match(css, /#primary-action:disabled[^}]*pointer-events:\s*none/);
});

test('layout resta mobile e il campo usa la griglia fluida esistente', () => {
  const profilePanel = html.slice(html.indexOf('id="profile-settings-panel"'), html.indexOf('</details>', html.indexOf('id="profile-settings-panel"')));
  assert.match(profilePanel, /class="field"[\s\S]*id="automatic-break-time"/);
  assert.match(css, /@media \(max-width:\s*520px\)/);
  assert.match(css, /\.field-grid/);
  assert.match(css, /min-width:\s*320px/);
});

test('patch funzionale non introduce riferimenti bootstrap, auth o worker', () => {
  assert.doesNotMatch(app, /pause-restoration.*bootstrap|sw\.v3\.4\.3\.4/);
  assert.doesNotMatch(html, /pause-restoration.*bootstrap/);
});
