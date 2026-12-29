// The installable app: what scripts/build.mjs adds to dist/ (descaps-common's buildPwa with scripts/pwa.mjs), then its
// service worker run against a fake network: the page opens offline once it was kept.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPwa, LANGS } from 'descaps-common/pwa/build';
import { distFetch, loadServiceWorker } from 'descaps-common/pwa/testing';
import { app } from '../scripts/pwa.mjs';

const pngSize = file => {
  const b = readFileSync(file);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

/** A dist/ made from public/ (app.js stubbed when the page is not built), with the PWA files. */
function built() {
  const dir = mkdtempSync(join(tmpdir(), 'pigment-pwa-'));
  cpSync(new URL('../public/', import.meta.url), dir, { recursive: true });
  if (!existsSync(join(dir, 'app.js'))) writeFileSync(join(dir, 'app.js'), '');
  return { dir, ...buildPwa(dir, app) };
}

test("the icons: 192 and 512 px, maskable, Apple's 180 px", () => {
  const icons = new URL('../public/icons/', import.meta.url).pathname;
  assert.deepEqual(pngSize(join(icons, 'icon-192.png')), [192, 192]);
  assert.deepEqual(pngSize(join(icons, 'icon-512.png')), [512, 512]);
  assert.deepEqual(pngSize(join(icons, 'maskable-512.png')), [512, 512]);
  assert.deepEqual(pngSize(join(icons, 'apple-touch-icon.png')), [180, 180]);
});

test('the build writes a manifest per language, the offline page and the worker', () => {
  const { dir, shell } = built();
  for (const l of ['', ...LANGS.map(l => `.${l}`)]) {
    const m = JSON.parse(readFileSync(join(dir, `manifest${l}.webmanifest`), 'utf8'));
    assert.equal(m.name, 'Pigment');
    assert.equal(m.display, 'standalone');
    assert.equal(m.theme_color, '#2f6b2b');
    assert.ok(m.description.length > 20, `${l}: ${m.description}`);
  }
  assert.match(JSON.parse(readFileSync(join(dir, 'manifest.fr.webmanifest'), 'utf8')).description, /solveur/);
  assert.ok(shell.includes('/') && shell.includes('/app.js') && shell.includes('/style.css') && shell.includes('/offline'));
  rmSync(dir, { recursive: true });
});

test('the page opens from the kept shell when the network is gone', async t => {
  const { dir } = built();
  t.after(() => rmSync(dir, { recursive: true }));
  const source = readFileSync(join(dir, 'sw.js'), 'utf8');
  const page = readFileSync(join(dir, 'index.html'), 'utf8');
  const files = distFetch(dir);
  let online = true;
  const sw = loadServiceWorker(source, {
    origin: 'https://pigment.example',
    fetch: req => (online ? files(req) : Promise.reject(new TypeError('offline'))),
  });
  await sw.install();
  await sw.activate();
  online = false;
  const { handled, response } = await sw.fetch('/', { mode: 'navigate' });
  assert.ok(handled);
  assert.equal(await response.text(), page);
});
