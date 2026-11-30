export function normalizeInvitationIds(values) {
  return [...new Set((Array.isArray(values) ? values : [])
    .filter((value) => typeof value === 'string' && value.trim())
    .map((value) => value.trim()))];
}

export function normalizeExitReminder(value) {
  if (!value || typeof value !== 'object' || !value.entryKey) return null;
  return {
    entryKey: String(value.entryKey),
    workDate: String(value.workDate || ''),
    forecastAt: String(value.forecastAt || ''),
    dueAt: String(value.dueAt || ''),
    automatic: value.automatic === true,
    createdAt: String(value.createdAt || new Date().toISOString())
  };
}

export function notificationBadgeState({ invitationIds = [], exitReminder = null } = {}) {
  const invitations = normalizeInvitationIds(invitationIds);
  const exit = normalizeExitReminder(exitReminder);
  const count = invitations.length + (exit ? 1 : 0);
  const parts = [];
  if (invitations.length) parts.push(`${invitations.length} invit${invitations.length === 1 ? 'o' : 'i'} calendario`);
  if (exit) parts.push('1 promemoria di uscita');
  return {
    count,
    invitationIds: invitations,
    exitReminder: exit,
    label: count ? `${count} notifiche da gestire: ${parts.join(', ')}` : 'Nessuna notifica da gestire'
  };
}

export function createExitReminder({ day, result, forecast, dueAt, automatic = false, now = new Date() }) {
  if (!day?.work_date || !result?.firstEntry || !forecast || !dueAt) return null;
  return normalizeExitReminder({
    entryKey: `${day.work_date}|${result.firstEntry.toISOString()}`,
    workDate: day.work_date,
    forecastAt: forecast.toISOString(),
    dueAt: dueAt.toISOString(),
    automatic,
    createdAt: now.toISOString()
  });
}

export function reminderIsDue(reminder, now = new Date()) {
  const normalized = normalizeExitReminder(reminder);
  if (!normalized) return false;
  const due = new Date(normalized.dueAt);
  return !Number.isNaN(due.getTime()) && due.getTime() <= now.getTime();
}

export function shouldCountExitReminder({ reminder, dayState, currentEntryKey, workDate }) {
  const normalized = normalizeExitReminder(reminder);
  if (!normalized) return false;
  if (normalized.workDate !== workDate || normalized.entryKey !== currentEntryKey) return false;
  return ['working', 'paused'].includes(dayState);
}

export function systemNotificationAllowed({ permission, enabled, notifiedEntry, entryKey }) {
  return enabled === true && permission === 'granted' && Boolean(entryKey) && notifiedEntry !== entryKey;
}
