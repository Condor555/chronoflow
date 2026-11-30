import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  allocationDialogSeed,
  mergeCreatedAllocations
} from '../src/allocation-dialog-policy.mjs';

const [app, worker] = await Promise.all([
  readFile(new URL('../src/app.js', import.meta.url), 'utf8'),
  readFile(new URL('../sw.v3.4.2.js', import.meta.url), 'utf8')
]);

const EXISTING = [{
  id: 'allocation-ia38',
  project_id: 'project-ia38',
  work_date: '2026-11-30',
  duration_minutes: 456,
  allocation_method: 'automatic',
  note: 'persistita anche in localStorage'
}];

test('nuova registrazione ignora sempre le allocazioni già presenti o ripristinate dalla cache', () => {
  const seed = allocationDialogSeed({ allocations: EXISTING });
  assert.equal(seed.mode, 'create');
  assert.equal(seed.editingAllocationId, null);
  assert.deepEqual(seed.selectedProjectIds, []);
  assert.deepEqual(seed.manualHours, []);
  assert.equal(seed.note, '');
  assert.equal(seed.title, 'Registra attività');
});

test('le selezioni esistenti vengono inizializzate solo da una modifica esplicita', () => {
  const seed = allocationDialogSeed({
    allocations: EXISTING,
    allocationId: 'allocation-ia38',
    minutesToHours: (minutes) => String(minutes / 60)
  });
  assert.equal(seed.mode, 'edit');
  assert.equal(seed.editingAllocationId, 'allocation-ia38');
  assert.deepEqual(seed.selectedProjectIds, ['project-ia38']);
  assert.deepEqual(seed.manualHours, [['project-ia38', '7.6']]);
  assert.equal(seed.note, 'persistita anche in localStorage');
});

test('creare una nuova assegnazione conserva quelle già salvate senza preselezionarle', () => {
  const created = [{ id: 'new', project_id: 'project-new' }];
  assert.deepEqual(mergeCreatedAllocations(EXISTING, created), [...EXISTING, ...created]);
  const updatedSameProject = [{ id: 'allocation-ia38', project_id: 'project-ia38', duration_minutes: 120 }];
  assert.deepEqual(mergeCreatedAllocations(EXISTING, updatedSameProject), updatedSameProject);
});

test('Home e Calendario aprono entrambi il percorso create senza allocationId', () => {
  assert.match(app, /#add-today-allocation"\)\.addEventListener\("click", \(\) => openAllocationDialog\(isoDateLocal\(\)\)\)/);
  assert.match(app, /#add-day-allocation"\)\.addEventListener\("click", \(\) => openAllocationDialog\(\$\("#day-date"\)\.value\)\)/);
});

test('chiusura e riapertura azzerano stato transitorio, ricerca e controlli renderizzati', () => {
  assert.match(app, /function resetAllocationDialogState\(\)[\s\S]*allocationSelectedProjects = new Set\(\)/);
  assert.match(app, /resetAllocationDialogState\(\)[\s\S]*allocation-project-search"\)\.value = ""/);
  assert.match(app, /#allocation-dialog"\)\.addEventListener\("close", resetAllocationDialogState\)/);
  assert.match(app, /resetAllocationDialogState\(\);[\s\S]*state\.allocationSelectedProjects = new Set\(seed\.selectedProjectIds\)/);
});

test('la nuova registrazione aggiunge senza cancellare, la modifica esplicita sostituisce', () => {
  assert.match(app, /const editingExisting = Boolean\(state\.editingAllocationId\)/);
  assert.match(app, /const next = editingExisting \? submitted : mergeCreatedAllocations\(existing, submitted\)/);
});

test('service worker 3.4.2 include la policy usata dal runtime', () => {
  assert.match(worker, /allocation-dialog-policy\.mjs/);
  assert.match(worker, /chrono-flow-v3\.4\.2-allocation-modal-reset/);
});
