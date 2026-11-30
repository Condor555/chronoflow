#!/usr/bin/env python3
import json
import subprocess
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
PORT = 8765
BASE = f"http://127.0.0.1:{PORT}"
CHROME = "/opt/pw-browsers/chromium-1228/chrome-linux64/chrome"
TODAY = "2026-11-30"

FAKE_BACKEND = r"""
(() => {
  const today = '2026-11-30';
  const user = { id: 'user-1', email: 'fabrizio@example.test', user_metadata: { display_name: 'Fabrizio' } };
  const projects = [
    { id: 'project-training', user_id: user.id, code: '5136_001P', description: 'Formazione personale', is_active: true },
    { id: 'project-ia15', user_id: user.id, code: 'IA15.1R01.A01', description: 'PED Velocizz. Grassano-Bernalda', is_active: true },
    { id: 'project-ia38', user_id: user.id, code: 'IA38.1V05.A01', description: 'VP PE Taranto-Nasisi', is_active: true }
  ];
  const persistedAllocation = {
    id: 'allocation-ia38', user_id: user.id, project_id: 'project-ia38', work_date: today,
    start_time: null, end_time: null, duration_minutes: 456, allocation_method: 'automatic',
    note: '', created_at: `${today}T08:00:00.000Z`, updated_at: `${today}T08:00:00.000Z`
  };
  const profile = {
    id: user.id, display_name: 'Fabrizio', target_minutes: 456,
    office_break_minutes: 30, smart_break_minutes: 60, travel_break_minutes: 30,
    overtime_threshold: 10, ticket_office: true, ticket_smart: true, ticket_travel: true,
    timezone: 'Europe/Rome',
    family_settings: {
      children: [], parental_role: 'unspecified', show_paternity_alternative: false,
      work_modes: { office: true, smart: true, travel: true, saturday: true },
      absence_features: { vacation: true, sickness: false, marriage_leave: false, recovery: false },
      summary_preferences: { show_distribution: true, show_annual_table: false },
      overtime_settings: { smart: false, travel: false },
      projects_enabled: true,
      default_project_id: 'project-ia38',
      contract_settings: { sunday_holiday_rule: 'none', sunday_holiday_adjustments: {}, local_holiday: null,
        leave_settings: { default_vacation_days: 20, default_suppressed_holiday_days: 4, years: {} } }
    }
  };
  const tables = {
    profiles: [profile],
    work_projects: projects,
    work_allocations: [persistedAllocation],
    work_days: []
  };
  const calls = [];
  globalThis.__fakeCalls = calls;
  globalThis.__fakeTables = tables;

  class Query {
    constructor(table) { this.table = table; this.filters = []; this.operation = 'select'; this.payload = null; this.wantSingle = false; }
    select() { return this; }
    order() { return this; }
    gte(key, value) { this.filters.push([key, 'gte', value]); return this; }
    lte(key, value) { this.filters.push([key, 'lte', value]); return this; }
    eq(key, value) { this.filters.push([key, 'eq', value]); return this; }
    in(key, value) { this.filters.push([key, 'in', value]); return this; }
    limit() { return this; }
    upsert(payload) { this.operation = 'upsert'; this.payload = payload; calls.push({ table: this.table, operation: 'upsert', payload }); return this; }
    insert(payload) { this.operation = 'upsert'; this.payload = payload; calls.push({ table: this.table, operation: 'insert', payload }); return this; }
    delete() { this.operation = 'delete'; calls.push({ table: this.table, operation: 'delete' }); return this; }
    maybeSingle() { this.wantSingle = true; return Promise.resolve(this.result()); }
    single() { this.wantSingle = true; return Promise.resolve(this.result()); }
    filtered() {
      return [...(tables[this.table] || [])].filter((row) => this.filters.every(([key, op, value]) => {
        if (op === 'eq') return row[key] === value;
        if (op === 'gte') return row[key] >= value;
        if (op === 'lte') return row[key] <= value;
        if (op === 'in') return value.includes(row[key]);
        return true;
      }));
    }
    result() {
      if (this.operation === 'upsert') {
        const incoming = Array.isArray(this.payload) ? this.payload : [this.payload];
        const current = tables[this.table] || (tables[this.table] = []);
        for (const row of incoming) {
          const key = this.table === 'work_days' ? `${row.user_id}|${row.work_date}` : row.id;
          const index = current.findIndex((item) => (this.table === 'work_days' ? `${item.user_id}|${item.work_date}` : item.id) === key);
          if (index >= 0) current[index] = { ...current[index], ...row };
          else current.push({ ...row });
        }
        const data = Array.isArray(this.payload) ? incoming : incoming[0];
        return { data, error: null };
      }
      if (this.operation === 'delete') {
        const removed = this.filtered();
        tables[this.table] = (tables[this.table] || []).filter((row) => !removed.includes(row));
        return { data: removed, error: null };
      }
      const rows = this.filtered();
      return { data: this.wantSingle ? (rows[0] || null) : rows, error: null };
    }
    then(resolve, reject) { return Promise.resolve(this.result()).then(resolve, reject); }
  }

  globalThis.__fakeSupabase = {
    auth: {
      onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; },
      async getSession() { return { data: { session: { user } }, error: null }; },
      async signOut() { return { error: null }; }
    },
    from(table) { return new Query(table); },
    async rpc(name, args) { calls.push({ operation: 'rpc', name, args }); return { data: [], error: null }; }
  };

  localStorage.setItem(`chrono-flow:v3:projects:${user.id}`, JSON.stringify({
    projects,
    allocations: [persistedAllocation]
  }));
})();
"""

CDN_MODULE = "export function createClient(){ return globalThis.__fakeSupabase; }"


def selected_codes(page):
    return page.locator('#allocation-project-options input[type="checkbox"]:checked').evaluate_all(
        "els => els.map(el => el.closest('label').querySelector('strong').textContent)"
    )


def assert_new_modal_clean(page, source):
    expect(page.locator('#allocation-dialog')).to_have_attribute('open', '')
    expect(page.locator('#allocation-dialog-title')).to_have_text('Registra attività')
    expect(page.locator('#allocation-project-search')).to_have_value('')
    assert selected_codes(page) == [], f"{source}: expected zero selections, got {selected_codes(page)}"


def run():
    server = subprocess.Popen(
        [sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'],
        cwd=ROOT,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        time.sleep(0.5)
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, executable_path=CHROME, args=['--no-sandbox'])
            context = browser.new_context(service_workers='block', viewport={"width": 1180, "height": 900})
            context.add_init_script(FAKE_BACKEND)
            page = context.new_page()
            page.route('https://cdn.jsdelivr.net/**', lambda route: route.fulfill(
                status=200, content_type='text/javascript', body=CDN_MODULE
            ))
            page.goto(BASE, wait_until='networkidle')
            expect(page.locator('#app-shell')).to_be_visible()
            expect(page.locator('#today-screen')).to_be_visible()

            # Home gate: loading/rendering alone must not create today's day.
            expect(page.locator('.location-choice')).to_be_visible()
            expect(page.locator('.location-option[aria-pressed="true"]')).to_have_count(0)
            expect(page.locator('#today-work-content')).to_be_hidden()
            initial_day_writes = page.evaluate("__fakeCalls.filter(c => c.table === 'work_days' && c.operation === 'upsert').length")
            assert initial_day_writes == 0, f"Home render created {initial_day_writes} work_days rows"

            # One tap selects Ufficio and creates exactly one effective day.
            page.locator('.location-option[data-location="office"]').click()
            expect(page.locator('.location-option[data-location="office"]')).to_have_attribute('aria-pressed', 'true')
            expect(page.locator('#today-work-content')).to_be_visible()
            expect(page.locator('#primary-action')).to_be_visible()
            day_writes_after_tap = page.evaluate("__fakeCalls.filter(c => c.table === 'work_days' && c.operation === 'upsert').length")
            assert day_writes_after_tap == 1, f"expected one day write after tap, got {day_writes_after_tap}"

            # HOME create flow: persisted/default IA38 must not be selected.
            page.locator('#add-today-allocation').click()
            assert_new_modal_clean(page, 'Home first open')
            page.locator('#allocation-project-search').fill('IA38')
            expect(page.locator('#allocation-project-search')).to_have_value('IA38')
            page.locator('#close-allocation-dialog').click()
            expect(page.locator('#allocation-dialog')).not_to_have_attribute('open', '')
            page.locator('#add-today-allocation').click()
            assert_new_modal_clean(page, 'Home reopen')
            page.locator('#close-allocation-dialog').click()

            # Explicit edit is the only path that seeds existing allocations.
            page.locator('#today-allocation-list .allocation-edit').click()
            expect(page.locator('#allocation-dialog-title')).to_have_text('Modifica attività')
            expect(page.locator('#allocation-project-search')).to_have_value('')
            assert selected_codes(page) == ['IA38.1V05.A01'], f"explicit edit did not seed IA38: {selected_codes(page)}"
            page.locator('#close-allocation-dialog').click()
            page.locator('#add-today-allocation').click()
            assert_new_modal_clean(page, 'Home create after explicit edit')
            page.locator('#close-allocation-dialog').click()

            # Home time editor opens the real day dialog and persists edited times.
            page.locator('#edit-today-times').click()
            expect(page.locator('#day-dialog')).to_have_attribute('open', '')
            expect(page.locator('#day-entry-time')).to_be_focused()
            page.locator('#day-entry-time').fill('08:10')
            page.locator('#day-pause-start-time').fill('12:30')
            page.locator('#day-pause-end-time').fill('13:00')
            page.locator('#day-exit-time').fill('16:16')
            page.locator('#day-form button[type="submit"]').click()
            expect(page.locator('#day-dialog')).not_to_have_attribute('open', '')
            saved_events = page.evaluate("__fakeTables.work_days.find(d => d.work_date === '2026-11-30').events.map(e => e.type)")
            assert saved_events == ['entry', 'pause', 'resume', 'exit'], f"time edit saved wrong events: {saved_events}"

            # CALENDAR create flow, including close/reopen, must also start clean.
            page.locator('.nav-item[data-target="calendar"]').click()
            expect(page.locator('#calendar-screen')).to_be_visible()
            page.locator(f'.calendar-day[data-work-date="{TODAY}"]').click()
            expect(page.locator('#day-dialog')).to_have_attribute('open', '')
            page.locator('#add-day-allocation').click()
            assert_new_modal_clean(page, 'Calendar first open')
            page.locator('#allocation-project-search').fill('IA38')
            page.locator('#close-allocation-dialog').click()
            page.locator('#add-day-allocation').click()
            assert_new_modal_clean(page, 'Calendar reopen')
            page.locator('#close-allocation-dialog').click()

            # Calendar explicit edit seeds saved allocation; subsequent create is clean again.
            page.locator('#day-allocation-list .allocation-edit').click()
            expect(page.locator('#allocation-dialog-title')).to_have_text('Modifica attività')
            assert selected_codes(page) == ['IA38.1V05.A01']
            page.locator('#close-allocation-dialog').click()
            page.locator('#add-day-allocation').click()
            assert_new_modal_clean(page, 'Calendar create after explicit edit')
            page.locator('#close-allocation-dialog').click()

            page.screenshot(path=str(ROOT / 'tests' / 'e2e-v3.4.2-final.png'), full_page=True)

            # Repeat the two create entry points on a phone-sized viewport.
            mobile = browser.new_context(service_workers='block', viewport={"width": 390, "height": 844}, is_mobile=True)
            mobile.add_init_script(FAKE_BACKEND)
            mobile_page = mobile.new_page()
            mobile_page.route('https://cdn.jsdelivr.net/**', lambda route: route.fulfill(
                status=200, content_type='text/javascript', body=CDN_MODULE
            ))
            mobile_page.goto(BASE, wait_until='networkidle')
            expect(mobile_page.locator('#today-work-content')).to_be_hidden()
            mobile_page.locator('.location-option[data-location="office"]').click()
            mobile_page.locator('#add-today-allocation').click()
            assert_new_modal_clean(mobile_page, 'Mobile Home')
            mobile_page.locator('#close-allocation-dialog').click()
            mobile_page.locator('.nav-item[data-target="calendar"]').click()
            mobile_page.locator(f'.calendar-day[data-work-date="{TODAY}"]').click()
            mobile_page.locator('#add-day-allocation').click()
            assert_new_modal_clean(mobile_page, 'Mobile Calendar')
            mobile_page.locator('#close-allocation-dialog').click()
            mobile_page.screenshot(path=str(ROOT / 'tests' / 'e2e-v3.4.2-mobile.png'), full_page=True)
            mobile.close()

            # A real create submission must append to persisted allocations,
            # not delete the allocation that was intentionally not selected.
            save_context = browser.new_context(service_workers='block', viewport={"width": 1180, "height": 900})
            save_context.add_init_script(FAKE_BACKEND)
            save_page = save_context.new_page()
            save_page.route('https://cdn.jsdelivr.net/**', lambda route: route.fulfill(
                status=200, content_type='text/javascript', body=CDN_MODULE
            ))
            save_page.goto(BASE, wait_until='networkidle')
            save_page.locator('.location-option[data-location="office"]').click()
            save_page.locator('#edit-today-times').click()
            save_page.locator('#day-entry-time').fill('08:00')
            save_page.locator('#day-pause-start-time').fill('12:30')
            save_page.locator('#day-pause-end-time').fill('13:00')
            save_page.locator('#day-exit-time').fill('16:06')
            save_page.locator('#day-form button[type="submit"]').click()
            expect(save_page.locator('#day-dialog')).not_to_have_attribute('open', '')
            save_page.locator('#add-today-allocation').click()
            assert_new_modal_clean(save_page, 'Create before submit')
            save_page.locator('#allocation-project-options input[value="project-training"]').check()
            save_page.locator('#allocation-form button[type="submit"]').click()
            expect(save_page.locator('#allocation-dialog')).not_to_have_attribute('open', '')
            persisted_codes = save_page.evaluate("__fakeTables.work_allocations.map(a => a.project_id).sort()")
            assert persisted_codes == ['project-ia38', 'project-training'], f"create removed persisted allocation: {persisted_codes}"
            save_page.locator('#add-today-allocation').click()
            assert_new_modal_clean(save_page, 'Create reopen after submit')
            save_page.locator('#close-allocation-dialog').click()
            save_context.close()

            print(json.dumps({
                'status': 'passed',
                'browser': browser.version,
                'home_day_writes_before_tap': initial_day_writes,
                'home_day_writes_after_tap': day_writes_after_tap,
                'home_create_selected': 0,
                'calendar_create_selected': 0,
                'mobile_home_create_selected': 0,
                'mobile_calendar_create_selected': 0,
                'create_submit_preserved_projects': persisted_codes,
                'explicit_edit_selected': ['IA38.1V05.A01'],
                'saved_time_events': saved_events
            }, ensure_ascii=False))
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=5)


if __name__ == '__main__':
    run()
