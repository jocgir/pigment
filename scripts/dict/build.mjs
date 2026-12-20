// Builds the dictionaries of a language from a frequency list and a Hunspell dictionary, into public/dict/:
// <lang>-<L>.txt (the words, most common first) and <lang>-<L>.f.txt (their flags), for L from 4 to 11, and the
// language's entry in public/dict/meta.json (its counts; the rest of the entry is written by hand).
//
// The sources are downloaded into sources/ (git-ignored), once:
//   sources/freq/<code>_full.txt      OpenSubtitles 2018 word frequencies, https://github.com/hermitdave/FrequencyWords (CC BY-SA 4.0)
//   sources/hunspell/<dic>.dic, .aff  LibreOffice's dictionaries, https://github.com/LibreOffice/dictionaries
// and Hunspell must be installed (brew install hunspell).
//
// A word is kept when Hunspell accepts it (in lower case, or capitalised: German nouns), has only letters, and is
// 4 to 11 letters long once folded: accents dropped (É → E, Ä → A), ß → SS, Œ → OE; Spanish keeps Ñ. Words that
// fold the same are one word, their counts added. The common words are those seen at least COMMON_PER_MILLION times
// per million words of subtitles; the others are rare.
// Flags: a word that Hunspell gives as its own stem (-s) is a base form, never flagged. Otherwise it is a plural when a
// singular it may come from is a word (es, pt, it: CASAS → CASA, LIBRI → LIBRO), or when its stem is a noun it is not
// (de: HÄUSER → Haus); a conjugated verb when all its stems are infinitives (es, de only: Portuguese's and Italian's
// Hunspell dictionaries give a verb as the stem of many nouns, COISA → coisar).
// A proper noun is a word Hunspell accepts only capitalised (es, pt, it). In German every noun is capitalised: a
// German word is a proper noun when another language's dictionary flags it so (DAVID, TEXAS); build it last.
//
// Usage: node scripts/dict/build.mjs es pt de it
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const file = p => new URL(p, root);

/** What each language is built from, and how its words are told apart. */
const LANGS = {
  es: { freq: 'es', dic: 'es_ES', keep: 'ñ', conjugated: /(ar|er|ir)$/, proper: true,
    singulars: w => [w.replace(/s$/, ''), w.replace(/es$/, ''), w.replace(/ces$/, 'z')] },
  pt: { freq: 'pt_br', dic: 'pt_BR', keep: '', conjugated: null, proper: true,
    singulars: w => [w.replace(/s$/, ''), w.replace(/es$/, ''), w.replace(/(ões|ães|ãos)$/, 'ão'), w.replace(/is$/, 'l'), w.replace(/ns$/, 'm')] },
  it: { freq: 'it', dic: 'it_IT', keep: '', conjugated: null, proper: true,
    singulars: w => [w.replace(/i$/, 'o'), w.replace(/i$/, 'e'), w.replace(/e$/, 'a'), w.replace(/hi$/, 'o'), w.replace(/ghe$/, 'ga'), w.replace(/che$/, 'ca')] },
  de: { freq: 'de', dic: 'de_DE_frami', keep: '', conjugated: /^[a-zäöüß]+(en|ern|eln)$/, proper: false, singulars: null }
};
const COMMON_PER_MILLION = 1;
const MIN_COUNT = 2;
const FLAG = { plural: 2, conjugated: 4, proper: 8 };

/** The word as the game has it: upper case, accents dropped but the language's own letters kept. */
function fold(word, keep) {
  let w = word.toLowerCase().replace(/ß/g, 'ss').replace(/œ/g, 'oe').replace(/æ/g, 'ae');
  if (keep) w = w.replace(new RegExp(`[${keep}]`, 'g'), c => `\u0001${c.codePointAt(0)}\u0002`);
  w = w.normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (keep) w = w.replace(/\u0001(\d+)\u0002/g, (_, n) => String.fromCodePoint(+n));
  return w.toUpperCase();
}

/** Runs Hunspell on words, one per line; returns its output. */
function hunspell(dic, args, words) {
  const r = spawnSync('hunspell', ['-i', 'UTF-8', '-d', file(`sources/hunspell/${dic}`).pathname, ...args], { input: words.join('\n') + '\n', maxBuffer: 1 << 30, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`hunspell: ${r.stderr}`);
  return r.stdout;
}
const accepted = (dic, words) => new Set(hunspell(dic, ['-G'], words).split('\n').filter(Boolean));
/** Each word's stems (hunspell -s: « word stem » per line, a blank line after each word). */
function stems(dic, words) {
  const out = new Map();
  for (const line of hunspell(dic, ['-s'], words).split('\n')) {
    const [w, s] = line.split(' ');
    if (!w || !s) continue;
    if (!out.has(w)) out.set(w, []);
    out.get(w).push(s);
  }
  return out;
}
const cap = w => w[0].toUpperCase() + w.slice(1);
/** The proper nouns the other languages' dictionaries already flag (German capitalises every noun: it borrows theirs). */
function borrowedProper(except) {
  const meta = JSON.parse(readFileSync(file('public/dict/meta.json'), 'utf8')), out = new Set();
  for (const [code, m] of Object.entries(meta)) {
    if (code === except || !m.flags?.includes('proper')) continue;
    for (const len of Object.keys(m.lengths)) {
      const words = readFileSync(file(`public/dict/${code}-${len}.txt`), 'utf8').trim(), flags = readFileSync(file(`public/dict/${code}-${len}.f.txt`), 'utf8').trim();
      for (let i = 0; i < flags.length; i++) if ((flags.charCodeAt(i) - 48) & FLAG.proper) out.add(words.slice(i * +len, (i + 1) * +len));
    }
  }
  return out;
}

function build(code) {
  const L = LANGS[code];
  const letters = new RegExp(`^[a-zà-ÿœæß${L.keep}]+$`);
  let tokens = 0;
  const counts = new Map();
  for (const line of readFileSync(file(`sources/freq/${L.freq}_full.txt`), 'utf8').split('\n')) {
    const [w, n] = line.split(' ');
    if (!w) continue;
    tokens += +n;
    if (+n < MIN_COUNT || !letters.test(w)) continue;
    const len = fold(w, L.keep).length;
    if (len >= 4 && len <= 11) counts.set(w, (counts.get(w) || 0) + +n);
  }
  const words = [...counts.keys()];
  const lower = accepted(L.dic, words), upper = accepted(L.dic, words.map(cap));
  // The form Hunspell knows: lower case first, else capitalised.
  const known = words.filter(w => lower.has(w) || upper.has(cap(w))).map(w => (lower.has(w) ? w : cap(w)));
  const stemsOf = stems(L.dic, known), borrowed = L.proper ? null : borrowedProper(code);
  // The singulars a word may come from, and those Hunspell accepts.
  const singularsOf = w => (L.singulars ? L.singulars(w.toLowerCase()).filter(x => x !== w.toLowerCase() && x.length >= 2) : []);
  const realSingulars = accepted(L.dic, [...new Set(known.flatMap(singularsOf))]);

  const flagsOf = w => {
    let f = 0;
    if (L.proper ? /^[A-ZÀ-Ý]/.test(w) : borrowed.has(fold(w, L.keep))) f |= FLAG.proper;
    const ss = stemsOf.get(w) || [];
    if (ss.some(s => s.toLowerCase() === w.toLowerCase())) return f;
    // A plural: its singular is a word (es, pt, it), or its stem is a noun it is not (de: HÄUSER → Haus).
    if (L.singulars ? singularsOf(w).some(x => realSingulars.has(x)) : ss.some(s => /^[A-ZÄÖÜ]/.test(s) && s.toLowerCase() !== w.toLowerCase())) return f | FLAG.plural;
    if (L.conjugated && ss.length && ss.every(s => L.conjugated.test(s))) return f | FLAG.conjugated;
    return f;
  };

  // One entry per folded word: its counts added, its flags those of its most common form.
  const byFolded = new Map();
  for (const w of known) {
    const key = fold(w, L.keep), n = counts.get(w.toLowerCase()) ?? counts.get(w) ?? 0;
    const e = byFolded.get(key) ?? { n: 0, best: 0, flags: 0 };
    e.n += n;
    if (n > e.best) { e.best = n; e.flags = flagsOf(w); }
    byFolded.set(key, e);
  }
  const meta = JSON.parse(readFileSync(file('public/dict/meta.json'), 'utf8'));
  meta[code] ??= {};
  meta[code].lengths = {};
  const threshold = (COMMON_PER_MILLION * tokens) / 1e6;
  for (let len = 4; len <= 11; len++) {
    const list = [...byFolded].filter(([w]) => w.length === len).sort((a, b) => b[1].n - a[1].n || (a[0] < b[0] ? -1 : 1));
    const common = list.filter(([, e]) => e.n >= threshold).length;
    writeFileSync(file(`public/dict/${code}-${len}.txt`), list.map(([w]) => w).join('') + '\n');
    writeFileSync(file(`public/dict/${code}-${len}.f.txt`), list.map(([, e]) => String.fromCharCode(48 + e.flags)).join('') + '\n');
    meta[code].lengths[len] = { words: list.length, common };
    const count = f => list.filter(([, e]) => e.flags & f).length;
    console.log(`${code}-${len}: ${list.length} words, ${common} common · plural ${count(FLAG.plural)} · conjugated ${count(FLAG.conjugated)} · proper ${count(FLAG.proper)} · ${list.slice(0, 12).map(([w]) => w).join(' ')}`);
  }
  writeFileSync(file('public/dict/meta.json'), JSON.stringify(meta, null, 1) + '\n');
}

const codes = process.argv.slice(2);
if (!codes.length || codes.some(c => !LANGS[c])) { console.error(`Usage: node scripts/dict/build.mjs ${Object.keys(LANGS).join(' ')}`); process.exit(1); }
for (const c of codes) build(c);
