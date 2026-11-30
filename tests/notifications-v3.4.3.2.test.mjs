import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  createExitReminder,
  notificationBadgeState,
  reminderIsDue,
  shouldCountExitReminder,
  systemNotificationAllowed
} from '../src/notification-center.v3.4.3.2.mjs';

const [app, html, css, inbox] = await Promise.all([
  readFile(new URL('../src/app.js', import.meta.url), 'utf8'),
  readFile(new URL('../index.html', import.meta.url), 'utf8'),
  readFile(new URL('../styles.css', import.meta.url), 'utf8'),
  readFile(new URL('../src/calendar-invitation-inbox.mjs', import.meta.url), 'utf8')
]);

const firstEntry = new Date('2026-11-30T08:00:00.000Z');
const forecast = new Date('2026-11-30T16:00:00.000Z');
const dueAt = new Date('2026-11-30T15:55:00.000Z');
const reminder = createExitReminder({
  day: { work_date: '2026-11-30' }, result: { firstEntry }, forecast, dueAt, automatic: false,
  now: new Date('2026-11-30T15:55:00.000Z')
});

test('badge unificato deduplica inviti e conta una sola volta il promemoria uscita', () => {
  const state = notificationBadgeState({ invitationIds: ['a', 'a', 'b'], exitReminder: reminder });
  assert.equal(state.count, 3);
  assert.deepEqual(state.invitationIds, ['a', 'b']);
  assert.match(state.label, /2 inviti calendario/);
  assert.match(state.label, /1 promemoria di uscita/);
});

test('notifiche già risolte non sono conteggiate', () => {
  assert.equal(notificationBadgeState({ invitationIds: [], exitReminder: null }).count, 0);
  assert.equal(shouldCountExitReminder({
    reminder, dayState: 'exited', currentEntryKey: reminder.entryKey, workDate: '2026-11-30'
  }), false);
  assert.equal(shouldCountExitReminder({
    reminder, dayState: 'working', currentEntryKey: 'altra-sessione', workDate: '2026-11-30'
  }), false);
});

test('promemoria uscita è generato solo per la sessione corrente e diventa dovuto al momento previsto', () => {
  assert.ok(reminder);
  assert.equal(reminder.entryKey, '2026-11-30|2026-11-30T08:00:00.000Z');
  assert.equal(reminderIsDue(reminder, new Date('2026-11-30T15:54:59.000Z')), false);
  assert.equal(reminderIsDue(reminder, new Date('2026-11-30T15:55:00.000Z')), true);
  assert.equal(shouldCountExitReminder({
    reminder, dayState: 'paused', currentEntryKey: reminder.entryKey, workDate: '2026-11-30'
  }), true);
});

test('permesso concesso abilita il sistema, negato/default usa il fallback in-app', () => {
  assert.equal(systemNotificationAllowed({ permission: 'granted', enabled: true, notifiedEntry: '', entryKey: reminder.entryKey }), true);
  assert.equal(systemNotificationAllowed({ permission: 'denied', enabled: true, notifiedEntry: '', entryKey: reminder.entryKey }), false);
  assert.equal(systemNotificationAllowed({ permission: 'default', enabled: true, notifiedEntry: '', entryKey: reminder.entryKey }), false);
  assert.equal(systemNotificationAllowed({ permission: 'granted', enabled: true, notifiedEntry: reminder.entryKey, entryKey: reminder.entryKey }), false);
  assert.match(app, /if \(!systemShown\) showToast\(body\)/);
  assert.match(app, /La notifica di sistema non è disponibile/);
  assert.match(app, /enabled: \$\("#exit-notification-enabled"\)\.checked/);
});

test('foreground, background e riapertura PWA sono tutti gestiti', () => {
  const show = app.slice(app.indexOf('async function showExitNotification'), app.indexOf('function scheduleExitNotification'));
  assert.match(show, /document\.hidden && systemNotificationAllowed/);
  assert.match(show, /registration\.showNotification/);
  assert.match(show, /showToast\(body\)/);
  assert.match(app, /visibilitychange[\s\S]*reconcileExitReminderOnResume\(\)/);
  assert.match(app, /pageshow[\s\S]*reconcileExitReminderOnResume\(\)/);
  assert.match(app, /window\.addEventListener\("focus"[\s\S]*reconcileExitReminderOnResume\(\)/);
});

test('il promemoria viene risolto all’uscita, manualmente o aprendo la notifica', () => {
  assert.match(app, /shouldCountExitReminder/);
  assert.match(app, /resolvePendingExitReminder\(\)/);
  assert.match(app, /resolve-exit-reminder/);
  assert.match(app, /location\.hash !== "#exit-reminder"/);
  assert.match(app, /resolvePendingExitReminder\(\{ announceResolution: true \}\)/);
});

test('inviti calendario aggiornano lo stesso badge senza duplicazioni', () => {
  assert.match(app, /setPendingInvitationIds\(invitations\)/);
  assert.match(app, /normalizeInvitationIds/);
  assert.match(inbox, /await this\.onInvitations\(this\.invitations\);[\s\S]*await this\.onChanged/);
  assert.match(app, /notifiedInvitationIds\.includes\(invitation\.id\)/);
});

test('badge è visibile, accessibile e non aggiunge una seconda UI di notifica', () => {
  assert.match(html, /id="notification-badge"[^>]*role="status"[^>]*aria-label="Nessuna notifica da gestire"/);
  assert.match(html, /id="notification-center-status"[^>]*role="status"/);
  assert.match(html, /id="resolve-exit-reminder"/);
  assert.match(app, /badge\.setAttribute\("aria-label", badgeState\.label\)/);
  assert.match(app, /accountButton\.setAttribute\("aria-label"/);
  assert.match(css, /\.notification-badge/);
  assert.equal((html.match(/id="notification-badge"/g) || []).length, 1);
});
