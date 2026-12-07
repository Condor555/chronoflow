import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { workbookMonthlySummary } from '../src/calculations.mjs';
import {
  buildAllocationDurations,
  manualDurationMinutes,
  minutesToManualDuration
} from '../src/project-allocation-policy.mjs';

const [app, html, css] = await Promise.all([
  readFile(new URL('../src/app.js', import.meta.url), 'utf8'),
  readFile(new URL('../index.html', import.meta.url), 'utf8'),
  readFile(new URL('../styles.css', import.meta.url), 'utf8')
]);

test('riferimento buono pasto mantiene il default -2 e accetta mese stesso, precedente e altri valori', () => {
  const base = { year: 2027, month: 2, days: [], competenceDays: [] };
  assert.equal(workbookMonthlySummary(base).mealVoucherSourceMonth, 0);
  assert.equal(workbookMonthlySummary({ ...base, mealVoucherMonthOffset: 0 }).mealVoucherSourceMonth, 2);
  assert.equal(workbookMonthlySummary({ ...base, mealVoucherMonthOffset: 1 }).mealVoucherSourceMonth, 1);
  const fiveMonths = workbookMonthlySummary({ ...base, mealVoucherMonthOffset: 5 });
  assert.equal(fiveMonths.mealVoucherSourceYear, 2026);
  assert.equal(fiveMonths.mealVoucherSourceMonth, 9);
  assert.equal(fiveMonths.mealVoucherMonthOffset, 5);
});

test('nel 2026 il mese stesso è disponibile mentre un riferimento anteriore al 2026 resta non disponibile', () => {
  const base = { year: 2026, month: 0, days: [], competenceDays: [] };
  assert.notEqual(workbookMonthlySummary({ ...base, mealVoucherMonthOffset: 0 }).mealVouchers, null);
  assert.equal(workbookMonthlySummary({ ...base, mealVoucherMonthOffset: 2 }).mealVouchers, null);
});

test('Impostazioni espone e persiste un differimento configurabile da 0 a 12 mesi', () => {
  assert.match(html, /id="meal-voucher-month-offset"[^>]*min="0"[^>]*max="12"[^>]*step="1"/);
  assert.match(html, /0<\/strong> = mese stesso[\s\S]*1<\/strong> = mese precedente[\s\S]*2<\/strong> = due mesi prima/);
  assert.match(app, /meal_voucher_month_offset: 2/);
  assert.match(app, /meal_voucher_month_offset: clampInt\(input\.meal_voucher_month_offset, 0, 12, 2\)/);
  assert.match(app, /mealVoucherMonthOffset: mealVoucherMonthOffset\(\)/);
  assert.match(app, /familySettings\.meal_voucher_month_offset = clampInt\(\$\("#meal-voucher-month-offset"\)\.value, 0, 12, 2\)/);
});

test('durata manuale usa ore e minuti esatti senza conversione decimale', () => {
  assert.equal(manualDurationMinutes(7, 36), 456);
  assert.equal(manualDurationMinutes(0, 30), 30);
  assert.deepEqual(minutesToManualDuration(456), { hours: 7, minutes: 36 });
  assert.throws(() => manualDurationMinutes(7, 60), /0 e 59/);
  assert.deepEqual(buildAllocationDurations({
    mode: 'hours',
    projectIds: ['p1'],
    workedMinutes: 456,
    manualDurations: { p1: { hours: 7, minutes: 36 } }
  }), [{ projectId: 'p1', durationMinutes: 456 }]);
});

test('editor commessa rende campi separati per ore e minuti e layout mobile fluido', () => {
  assert.match(app, /allocation-hours-\$\{id\}/);
  assert.match(app, /allocation-minutes-\$\{id\}/);
  assert.match(app, /minutesInput\.max = "59"/);
  assert.match(app, /manualDurations: Object\.fromEntries|const manualDurations = Object\.fromEntries/);
  assert.match(css, /\.allocation-duration-inputs[\s\S]*repeat\(2, minmax\(92px, 1fr\)\)/);
  assert.doesNotMatch(app, /input\.step = "0\.01"/);
});

test('allocazione automatica segue il timer live e viene consolidata all uscita automatica', () => {
  const tick = app.slice(app.indexOf('function renderTodayTick()'), app.indexOf('function syncHomeClock()'));
  assert.match(tick, /updateLiveAutomaticAllocations\(date, result\.ordinaryWorkedMinutes\)/);
  assert.match(app, /function updateLiveAutomaticAllocations\(date, workedMinutes\)/);
  assert.match(app, /renderTodayProjects\(\);[\s\S]*scheduleLiveAutomaticAllocationSave\(date\)/);
  const autoExit = app.slice(app.indexOf('async function closeSmartDayWhenDue'), app.indexOf('const INSTALL_DISMISSAL_KEY'));
  assert.match(autoExit, /await recalculateAutomaticAllocationsForDay\(reconciled\.day\.work_date\)/);
});
