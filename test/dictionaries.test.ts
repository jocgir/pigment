// The dictionaries (public/dict/) agree with meta.json: every file there, of the right size and letters, flags only
// the kinds the language declares, and its examples and first game are words of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import meta from '../public/dict/meta.json' with { type: 'json' };
import { FLAGS, LAYOUTS, parseDictionary, type WordLangs } from '../shared/words.ts';
import { feedback } from '../shared/feedback.ts';

const langs = meta as unknown as WordLangs;
const read = (f: string) => readFileSync(new URL(`../public/dict/${f}`, import.meta.url), 'utf8');

test('every language: its files, counts, letters and flags', () => {
  for (const [code, l] of Object.entries(langs)) {
    assert.ok(LAYOUTS[l.layout], `${code}: layout`);
    assert.ok([...l.letters].every(c => LAYOUTS[l.layout].join('').includes(c)), `${code}: its keyboard has every letter`);
    const allowed = l.flags.reduce((m, f) => m | FLAGS[f], 0);
    for (const [len, { words, common }] of Object.entries(l.lengths)) {
      const d = parseDictionary(read(`${code}-${len}.txt`), read(`${code}-${len}.f.txt`), +len, common, l.letters);
      assert.equal(d.words.length, words, `${code}-${len}: count`);
      assert.ok(common > 0 && common <= words, `${code}-${len}: common`);
      assert.equal(read(`${code}-${len}.f.txt`).trim().length, words, `${code}-${len}: one flag per word`);
      assert.equal(d.set.size, words, `${code}-${len}: no word twice`);
      assert.ok(d.flags.every(f => (f & ~allowed) === 0), `${code}-${len}: only the flags it declares`);
    }
  }
});

test('every language: its examples and its first game are words of it', () => {
  for (const [code, l] of Object.entries(langs)) {
    const has = (w: string) => read(`${code}-${w.length}.txt`).trim().match(new RegExp(`.{${w.length}}`, 'g'))!.includes(w);
    for (const f of l.flags) for (const w of l.examples[f]!.split(', ')) assert.ok(has(w), `${code}: ${w}`);
    const [guess, answer] = l.sample;
    assert.ok(has(guess) && has(answer), `${code}: ${guess} ${answer}`);
    assert.notEqual(feedback(guess, answer), '0'.repeat(guess.length), `${code}: the first game shows some colour`);
  }
});
