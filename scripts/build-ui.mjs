// Bundles the page (src/ui/main.ts and what it imports) into public/app.js, an ES module. French, the UI's source
// language and fallback, is in app.js; each other language's catalog (locales/ui/<lang>.json) becomes its own chunk in
// public/chunks/, named by its content's hash, which the page loads only when it uses that language.
// The worker that scores the next guesses (src/ui/worker.ts) is bundled first, into a string app.js starts from a blob.
// The dictionaries are copied from descaps-words (the version package.json pins) into public/dict/, where the page
// fetches them.
// public/app.js, public/chunks/ and public/dict/ are generated: they are git-ignored. npm run dev and npm run deploy build them first.
// Usage: node scripts/build-ui.mjs [--watch]
import * as esbuild from 'esbuild';
import { cpSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';

const path = p => new URL(p, import.meta.url).pathname;

async function workerSource() {
  const r = await esbuild.build({
    entryPoints: [path('../src/ui/worker.ts')],
    bundle: true,
    format: 'iife',
    target: 'es2022',
    minify: true,
    write: false,
    logLevel: 'warning',
  });
  return r.outputFiles[0].text;
}

const options = async () => ({
  entryPoints: { app: path('../src/ui/main.ts') },
  outdir: path('../public/'),
  chunkNames: 'chunks/[name]-[hash]',
  bundle: true,
  splitting: true,
  format: 'esm',
  target: 'es2022',
  charset: 'utf8',
  define: { WORKER_SOURCE: JSON.stringify(await workerSource()) },
  logLevel: 'warning',
});

/** Copies descaps-words' lists (not its meta.json: app.js has it) into public/dict/. */
function copyDictionaries() {
  const from = dirname(createRequire(import.meta.url).resolve('descaps-words/meta.json'));
  const to = new URL('../public/dict/', import.meta.url);
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to.pathname, { recursive: true, filter: f => !f.endsWith('meta.json') });
}

export async function buildUi() {
  copyDictionaries();
  rmSync(new URL('../public/chunks/', import.meta.url), { recursive: true, force: true });
  await esbuild.build(await options());
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--watch')) {
    const ctx = await esbuild.context({ ...(await options()), logLevel: 'info' });
    await ctx.watch();
    console.log('Watching src/ui/ → public/app.js (restart for a change to the worker)');
  } else {
    await buildUi();
    console.log('public/app.js ready');
  }
}
