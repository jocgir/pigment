// The player's filter: what its fields read, the words it keeps, and that it stays apart from what the game showed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterTest, isBlank, noFilter, readField, readFilter, sift, type Filter } from '../shared/filter.ts';
import { tilesToCheck } from '../shared/help.ts';
import { addWord, candidates, parseDictionary, solved, toConfirm, type Row } from '../shared/words.ts';

const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  ES = `${AZ}Ñ`;
const WORDS = ['CASAS', 'PERRO', 'TEXAS', 'NIÑOS', 'VERDE', 'NINOS'];
const dict = (words: string[]) => parseDictionary(words.join(''), '', words[0].length, words.length, ES);
const filter = (f: Partial<Filter>, letters = ES): Filter => readFilter(f, letters);
const keeps = (f: Partial<Filter>, words = WORDS): string[] => words.filter(filterTest(filter(f)));

test('with: every letter, in any order, as many times as written', () => {
  assert.deepEqual(keeps({ with: 're' }), ['PERRO', 'VERDE']);
  assert.deepEqual(keeps({ with: 'ER' }), ['PERRO', 'VERDE']);
  assert.deepEqual(keeps({ with: 'EE' }), ['VERDE']);
  assert.deepEqual(keeps({ with: 'RER' }), ['PERRO']);
  assert.deepEqual(keeps({ with: 'SSS' }), []);
});

test('without: none of the letters', () => {
  assert.deepEqual(keeps({ without: 'S' }), ['PERRO', 'VERDE']);
  assert.deepEqual(keeps({ without: 'SV' }), ['PERRO']);
  assert.deepEqual(keeps({ with: 'E', without: 'E' }), []);
});

test('pattern: letters at given places; an incomplete one leaves the end free, a longer one keeps nothing', () => {
  for (const pattern of ['?E???', '.e...', '_E_*?', '?E']) assert.deepEqual(keeps({ pattern }), ['PERRO', 'TEXAS', 'VERDE'], pattern);
  assert.deepEqual(keeps({ pattern: '?E??E' }), ['VERDE']);
  assert.deepEqual(keeps({ pattern: '?E????' }), []);
  assert.deepEqual(keeps({ pattern: '??' }), WORDS);
});

test('the three together, and an empty filter', () => {
  assert.deepEqual(keeps({ with: 'SA', without: 'C', pattern: '?E' }), ['TEXAS']);
  assert.deepEqual(keeps({ with: 'SA', without: 'X', pattern: '?E' }), []);
  assert.deepEqual(keeps({}), WORDS);
  assert.ok(isBlank(noFilter()) && !isBlank(filter({ without: 'A' })));
});

test('letters read as the game reads them: accents folded, Ñ kept where the game has it, the others ignored', () => {
  assert.equal(readField('with', 'éÀñ', ES), 'EAÑ');
  assert.equal(readField('with', 'éÀñ', AZ), 'EAN');
  assert.equal(readField('with', 'e\u0301n\u0303', ES), 'EÑ', 'in two characters');
  assert.equal(readField('with', 'r, 1-?жße', AZ), 'RE');
  assert.equal(readField('pattern', ' ?.é_*ж-', AZ), '??E??');
  assert.equal(readField('pattern', '…a', AZ), '???A', 'three dots, as phones change them');
  assert.equal(readField('pattern', '？Ａ', AZ), '?A', 'full-width forms');
  assert.deepEqual(keeps({ with: 'ñ' }), ['NIÑOS']);
  assert.deepEqual(keeps({ pattern: '??n' }), ['NINOS']);
});

test('what it does: nothing, some words kept, none left by the filter alone, or a pattern too long', () => {
  const d = dict(WORDS),
    all = WORDS.map((_, i) => i);
  const effect = (f: Partial<Filter>, possible = all): unknown[] => Object.values(sift(d, possible, [], filter(f), 5));
  assert.deepEqual(effect({}), [all, 'off']);
  assert.deepEqual(effect({ pattern: '?????' }), [all, 'off']);
  assert.deepEqual(effect({ with: 'EE' }), [[4], 'on'], 'with no guess at all');
  assert.deepEqual(effect({ with: 'Z' }), [[], 'none']);
  assert.deepEqual(effect({ pattern: '??????' }), [[], 'long']);
  assert.deepEqual(effect({ with: 'Z' }, []), [[], 'on'], 'nothing fits without it either: not its doing');
});

test('one word left by the filter: neither found nor asked about, and it makes no tile certain', () => {
  const d = dict(['CRATE', 'TRACE', 'PLATE']),
    possible = candidates(d, [], 0);
  const { kept } = sift(d, possible, [], filter({ pattern: 'C' }), 5);
  assert.deepEqual(kept, [0]);
  // Added from the filtered list, it is coloured by the possible words before the filter.
  const rows = addWord(
    [],
    'CRATE',
    possible.map(i => d.words[i]),
  );
  assert.deepEqual([solved(rows), toConfirm(rows)], [null, null]);
  assert.deepEqual(rows, addWord([], 'CRATE', d.words));
  assert.notEqual(rows[0].p, '22222');
});

test('the word found, or nothing that fits: the filter changes neither', () => {
  const d = dict(['CRATE', 'TRACE']),
    found: Row[] = [{ w: 'CRATE', p: '22222' }];
  assert.deepEqual(sift(d, candidates(d, found, 0), found, filter({ without: 'C' }), 5), { kept: [0], effect: 'off' });
  // One wrong colour: the help says so, whatever the filter.
  const wrong: Row[] = [{ w: 'CRATE', p: '22221' }],
    possible = candidates(d, wrong, 0);
  assert.deepEqual(possible, []);
  assert.equal(sift(d, possible, wrong, filter({ with: 'Z' }), 5).effect, 'on');
  assert.deepEqual(tilesToCheck(d, wrong, 0), [{ row: 0, i: 4 }]);
});
