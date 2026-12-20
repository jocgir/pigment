// The languages Pigment offers: descaps-words' lists (which test their own files) with how Pigment plays them
// (shared/langs.ts). Every language of descaps-words is offered; its keyboard has every letter; its examples and its
// first game are words of it, flagged as they say.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import meta from 'descaps-words/meta.json' with { type: 'json' };
import { PLAY, wordLangs } from '../shared/langs.ts';
import { FLAGS, LAYOUTS, parseDictionary, type WordLists } from '../shared/words.ts';
import { feedback } from '../shared/feedback.ts';

const lists = meta as unknown as WordLists;
const langs = wordLangs(lists);
const dir = dirname(createRequire(import.meta.url).resolve('descaps-words/meta.json'));
const load = (code: string, len: number) => parseDictionary(readFileSync(join(dir, `${code}-${len}.txt`), 'utf8'), readFileSync(join(dir, `${code}-${len}.f.txt`), 'utf8'), len, lists[code].lengths[len].common, lists[code].letters);

test("every language of descaps-words is offered, and only those", () => {
  assert.deepEqual(Object.keys(langs).sort(), Object.keys(lists).sort());
  assert.deepEqual(Object.keys(PLAY).sort(), Object.keys(lists).sort());
});

test('every language: its keyboard has every letter, and examples for every flag it knows', () => {
  for (const [code, l] of Object.entries(langs)) {
    assert.ok([...l.letters].every(c => LAYOUTS[l.layout].join('').includes(c)), `${code}: keyboard`);
    for (const f of l.flags) assert.ok(l.examples[f], `${code}: an example of ${f}`);
  }
});

test('every language: its examples are words flagged as they say, and its first game shows some colour', () => {
  for (const [code, l] of Object.entries(langs)) {
    for (const f of l.flags) for (const w of l.examples[f]!.split(', ')) {
      const d = load(code, w.length), i = d.words.indexOf(w);
      assert.ok(i >= 0, `${code}: ${w} is a word`);
      assert.ok(d.flags[i] & FLAGS[f], `${code}: ${w} is flagged ${f}`);
    }
    const [guess, answer] = l.sample;
    assert.ok(load(code, guess.length).set.has(guess) && load(code, answer.length).set.has(answer), `${code}: ${guess} ${answer}`);
    assert.notEqual(feedback(guess, answer), '0'.repeat(guess.length), `${code}: ${guess} ${answer}`);
  }
});
