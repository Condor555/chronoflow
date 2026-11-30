import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error('Playwright non installato. Esegui: npm install --no-save playwright && npx playwright install chromium');
  process.exit(2);
}

const widths = [320, 360, 375, 390, 430];
const screens = ['today', 'calendar', 'summary', 'settings'];
const url = pathToFileURL(resolve(new URL('..', import.meta.url).pathname, 'index.html')).href;
const browser = await chromium.launch({ headless: true });
const failures = [];

for (const width of widths) {
  const page = await browser.newPage({ viewport: { width, height: 780 }, deviceScaleFactor: 1 });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    document.querySelector('#loading-view').hidden = true;
    document.querySelector('#auth-view').hidden = true;
    document.querySelector('#configuration-view').hidden = true;
    document.querySelector('#app-shell').hidden = false;
    const long = 'COMMESSA-CON-UN-CODICE-MOLTO-LUNGO-SENZA-SPAZI';
    document.querySelectorAll('.project-admin-copy strong, .allocation-row-copy strong').forEach((node) => { node.textContent = long; });
    const email = document.querySelector('#account-email');
    if (email) email.textContent = 'nome.cognome.con.indirizzo.molto.lungo@example-enterprise.invalid';
  });

  for (const screen of screens) {
    await page.evaluate((active) => {
      document.querySelectorAll('[data-screen]').forEach((node) => { node.hidden = node.dataset.screen !== active; });
    }, screen);
    const metrics = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      documentWidth: document.documentElement.scrollWidth,
      bodyWidth: document.body.scrollWidth
    }));
    if (metrics.documentWidth > metrics.viewport || metrics.bodyWidth > metrics.viewport) {
      failures.push({ width, screen, ...metrics });
    }
  }

  await page.evaluate(() => {
    document.querySelectorAll('[data-screen]').forEach((node) => { node.hidden = node.dataset.screen !== 'today'; });
    const dialog = document.querySelector('#allocation-dialog');
    if (!dialog.open) dialog.showModal();
  });
  const dialogMetrics = await page.evaluate(() => {
    const dialog = document.querySelector('#allocation-dialog').getBoundingClientRect();
    return { left: dialog.left, right: dialog.right, width: dialog.width, viewport: document.documentElement.clientWidth };
  });
  if (dialogMetrics.left < 0 || dialogMetrics.right > dialogMetrics.viewport + 0.5) failures.push({ width, screen: 'allocation-dialog', ...dialogMetrics });
  await page.close();
}

await browser.close();
if (failures.length) {
  console.error(JSON.stringify({ passed: false, failures }, null, 2));
  process.exit(1);
}
console.log(JSON.stringify({ passed: true, widths, screens: [...screens, 'allocation-dialog'] }, null, 2));
