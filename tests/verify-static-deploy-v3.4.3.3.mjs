import { readFile, readdir, stat } from 'node:fs/promises';
import { resolve, relative, sep } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const critical = [
  'index.html',
  'bootstrap-recovery.html',
  'styles.css',
  'sw.js',
  'sw.v3.4.3.3.js',
  'src/app.v3.4.3.3.mjs',
  'src/app.js',
  'src/supabase-client.v3.0.3.mjs',
  'src/notification-center.v3.4.3.2.mjs',
  'src/calculations.mjs',
  'src/home-display.mjs',
  'src/day-source-of-truth.mjs',
  'src/allocation-dialog-policy.mjs'
];

async function filesUnder(path, rows = []) {
  for (const name of await readdir(path)) {
    const full = resolve(path, name);
    const info = await stat(full);
    if (info.isDirectory()) await filesUnder(full, rows);
    else rows.push(relative(root, full).split(sep).join('/'));
  }
  return rows;
}

const actual = await filesUnder(root);
const byLower = new Map(actual.map((path) => [path.toLowerCase(), path]));
const failures = [];
for (const expected of critical) {
  const found = byLower.get(expected.toLowerCase());
  if (!found) failures.push(`${expected}: file mancante`);
  else if (found !== expected) failures.push(`${expected}: case errato, trovato ${found}`);
}

const index = await readFile(resolve(root, 'index.html'), 'utf8');
for (const token of ['src/app.v3.4.3.3.mjs', 'sw.v3.4.3.3.js', 'id="bootstrap-recovery"', 'id="notification-badge"']) {
  if (!index.includes(token)) failures.push(`index.html: riferimento mancante ${token}`);
}
const entry = await readFile(resolve(root, 'src/app.v3.4.3.3.mjs'), 'utf8');
if (!entry.includes("import './app.js?v=3.4.3.3'")) failures.push('entry point: import app.js errato');
const swCompat = await readFile(resolve(root, 'sw.js'), 'utf8');
if (!swCompat.includes("importScripts('./sw.v3.4.3.3.js')")) failures.push('sw.js: target errato');

const baseUrl = process.argv[2]?.replace(/\/$/, '');
if (baseUrl) {
  const deployedCritical = [...critical, 'src/config.js'];
  const mimeRules = {
    '.html': /text\/html/i,
    '.css': /text\/css/i,
    '.js': /(?:java|ecma)script/i,
    '.mjs': /(?:java|ecma)script/i
  };
  for (const path of deployedCritical) {
    const response = await fetch(`${baseUrl}/${path}?deploy-check=3.4.3.3`, { cache: 'no-store' });
    if (!response.ok) {
      failures.push(`${path}: HTTP ${response.status}`);
      continue;
    }
    const extension = path.slice(path.lastIndexOf('.'));
    const rule = mimeRules[extension];
    const type = response.headers.get('content-type') || '';
    if (rule && !rule.test(type)) failures.push(`${path}: MIME ${type || '(assente)'}`);
    await response.arrayBuffer();
  }
}

if (failures.length) {
  console.error(JSON.stringify({ passed: false, baseUrl: baseUrl || null, failures }, null, 2));
  process.exit(1);
}
console.log(JSON.stringify({ passed: true, baseUrl: baseUrl || null, criticalFiles: critical.length }, null, 2));
