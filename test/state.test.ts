// The saved games: one per language of words and length, the options common to all, undo across them, damaged data,
// and the single game of earlier versions.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

// A fresh module for each test, as for each visit: its steps to undo and its games in memory start empty.
type Saved = typeof import('../src/ui/state.ts');
let visits = 0;
const visit = (): Promise<Saved> => import(`../src/ui/state.ts?visit=${++visits}`) as Promise<Saved>;
let { keepWord, layoutOf, layoutsFor, load, ownWords, pickLayout, remember, save, show, undo } = await visit();

const store = new Map<string, string>();
const storage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => {
    store.set(k, v);
  },
};
const use = (s: object): void => {
  Object.defineProperty(globalThis, 'localStorage', { value: s, configurable: true });
};
const put = (key: string, value: unknown): void => {
  store.set(key, JSON.stringify(value));
};
const RAIES = { w: 'RAIES', p: '00110' },
  PLUIE = { w: 'PLUIE', p: '22011', u: '00100' },
  MAISON = { w: 'MAISON', p: '010020' },
  NONE = { with: '', without: '', pattern: '' },
  RE = { with: 'RE', without: 'S', pattern: '?A' };

beforeEach(async () => {
  use(storage);
  store.clear();
  ({ layoutOf, layoutsFor, load, pickLayout, remember, save, show, undo } = await visit());
});

test('a first visit: an empty board, in the language of the page when it has words', () => {
  assert.deepEqual(load('fr'), {
    words: 'fr',
    len: 5,
    rows: [],
    cur: '',
    filter: NONE,
    hard: false,
    rare: true,
    layouts: {},
    exclude: { proper: true },
  });
  assert.equal(load('ja').words, 'en');
});

test('each language and length keeps its game and the word being typed; the options are common', async () => {
  const s = load('fr');
  s.rows = [RAIES, PLUIE];
  s.cur = 'AB';
  show(s, 'fr', 6);
  assert.deepEqual([s.len, s.rows, s.cur], [6, [], '']);
  s.rows = [MAISON];
  s.cur = 'C';
  s.hard = true;
  show(s, 'en', 6);
  assert.deepEqual([s.words, s.rows, s.cur, s.hard], ['en', [], '', true]);
  show(s, 'fr', 5);
  assert.deepEqual([s.rows, s.cur, s.hard], [[RAIES, PLUIE], 'AB', true]);
  show(s, 'fr', 6);
  save(s);
  ({ load } = await visit());
  assert.deepEqual(load('en'), {
    words: 'fr',
    len: 6,
    rows: [MAISON],
    cur: 'C',
    filter: NONE,
    hard: true,
    rare: true,
    layouts: {},
    exclude: { proper: true },
  });
});

test('undo across games: it goes back to the game changed, and leaves the others and the options as they are', () => {
  const s = load('fr');
  remember(s);
  s.rows = [RAIES];
  show(s, 'fr', 6);
  s.cur = 'MAI';
  s.hard = true;
  assert.ok(undo(s));
  assert.deepEqual([s.len, s.rows, s.hard], [5, [RAIES], true]);
  assert.ok(undo(s));
  assert.deepEqual([s.len, s.rows], [5, []]);
  assert.equal(undo(s), false);
  show(s, 'fr', 6);
  assert.equal(s.cur, 'MAI');
});

test('the filter is kept with each game; one saved before there was a filter, or a damaged one, still loads', async () => {
  const s = load('fr');
  s.filter = RE;
  show(s, 'fr', 6);
  assert.deepEqual(s.filter, NONE);
  s.filter = { ...NONE, with: 'Z' };
  show(s, 'fr', 5);
  assert.deepEqual(s.filter, RE);
  save(s);
  assert.equal('filter' in JSON.parse(store.get('pigment')!), false, 'not with the options');
  ({ load, save, show } = await visit());
  assert.deepEqual(load('en').filter, RE);
  put('pigment:fr-5', { rows: [RAIES], cur: 'AB' });
  assert.deepEqual([load('fr').rows, load('fr').cur, load('fr').filter], [[RAIES], 'AB', NONE]);
  for (const filter of [3, null, 'RE', [], { with: 3, pattern: null }]) {
    put('pigment:fr-5', { rows: [RAIES], cur: '', filter });
    assert.deepEqual([load('fr').rows, load('fr').filter], [[RAIES], NONE], JSON.stringify(filter));
  }
  put('pigment:fr-5', { rows: [], cur: '', filter: { with: 'é<b>', without: 4, pattern: '.a' } });
  assert.deepEqual(load('fr').filter, { with: 'EB', without: '', pattern: '?A' });
});

test('undo brings the filter back only when it takes back a step that cleared it', () => {
  const s = load('fr');
  s.filter = RE;
  // A colour, then the filter changed: undoing the colour leaves the filter.
  remember(s);
  s.rows = [RAIES];
  s.filter = { ...RE, with: 'R' };
  assert.ok(undo(s));
  assert.deepEqual([s.rows, s.filter], [[], { ...RE, with: 'R' }]);
  // « Clear all », and from another length.
  remember(s, true);
  s.filter = NONE;
  show(s, 'fr', 6);
  undo(s);
  assert.deepEqual([s.len, s.filter], [5, NONE]);
  undo(s);
  assert.deepEqual(s.filter, { ...RE, with: 'R' });
});

test('undoing a change of length keeps what was typed since in the game it returns from', () => {
  const s = load('fr');
  show(s, 'fr', 6);
  show(s, 'fr', 5);
  s.cur = 'ABCD';
  undo(s);
  assert.equal(s.len, 6);
  undo(s);
  assert.deepEqual([s.len, s.cur], [5, 'ABCD']);
});

test('the game of an earlier version becomes the game of its language and length', () => {
  put('pigment', { words: 'fr', len: 6, rows: [MAISON], cur: 'AB', hard: true, rare: false, layout: 'qwerty', exclude: { plural: true } });
  const s = load('en');
  assert.deepEqual(s, {
    words: 'fr',
    len: 6,
    rows: [MAISON],
    cur: 'AB',
    filter: NONE,
    hard: true,
    rare: false,
    layouts: { fr: 'qwerty' },
    exclude: { plural: true },
  });
  show(s, 'fr', 5);
  assert.deepEqual(s.rows, []);
  save(s);
  assert.equal(load('en').len, 5);
  show(s, 'fr', 6);
  assert.deepEqual([s.rows, s.cur], [[MAISON], 'AB']);
});

test('the deduced tiles are kept, one step undoes a green with them, and games saved before are read as they were', async () => {
  const { colourTile } = await import('../shared/words.ts');
  const before = [{ w: 'PLUIE', p: '00000', u: '11111' }, { w: 'MERCI', p: '00000', u: '11111' }, RAIES];
  put('pigment:fr-5', { rows: before, cur: '' });
  const s = load('fr');
  assert.deepEqual(s.rows, before);
  remember(s);
  s.rows = colourTile(s.rows, 0, 4, 2);
  save(s);
  assert.deepEqual(load('fr').rows, [{ w: 'PLUIE', p: '00002', u: '11110' }, { w: 'MERCI', p: '01000', u: '12111' }, RAIES]);
  assert.ok(undo(s));
  assert.deepEqual(s.rows, before);
});

test('« yellow or green » tiles are kept, and one step undoes a yellow with them', async () => {
  const { colourTile } = await import('../shared/words.ts');
  const s = load('fr'),
    before = ['PLUIE', 'CRANE', 'MERCI'].map(w => ({ w, p: '00000', u: '11111' }));
  s.rows = before;
  remember(s);
  s.rows = colourTile(s.rows, 0, 4, 1);
  save(s);
  assert.deepEqual(load('fr').rows, [
    { w: 'PLUIE', p: '00001', u: '11110' },
    { w: 'CRANE', p: '00001', u: '11113' },
    { w: 'MERCI', p: '00000', u: '14111' },
  ]);
  assert.ok(undo(s));
  assert.deepEqual(s.rows, before);
});

test('tiles not entered are kept, and one step undoes « the rest is grey »', async () => {
  const { clearColours, colourTile, restIsGrey } = await import('../shared/words.ts');
  const s = load('fr');
  s.rows = colourTile(clearColours([RAIES, { w: 'MAIRE', p: '00000' }, { w: 'TABLE', p: '00000' }, { w: 'PLAGE', p: '00000' }]), 0, 1, 1);
  save(s);
  assert.deepEqual(load('fr').rows, [
    { w: 'RAIES', p: '01000', u: '50555' },
    { w: 'MAIRE', p: '01000', u: '57555' },
    { w: 'TABLE', p: '01000', u: '57555' },
    { w: 'PLAGE', p: '00000', u: '55855' },
  ]);
  const before = structuredClone(s.rows);
  remember(s);
  s.rows = restIsGrey(s.rows, 3);
  save(s);
  assert.deepEqual(load('fr').rows[3], { w: 'PLAGE', p: '00000', u: '00800' });
  assert.ok(undo(s));
  assert.deepEqual(s.rows, before);
  assert.equal(undo(s), false);
});

test('a game cleared before tiles could be not entered: its dotted tiles still count as grey', async () => {
  const { candidates, parseDictionary } = await import('../shared/words.ts');
  put('pigment:fr-5', { rows: [{ w: 'RAIES', p: '00000', u: '11111' }], cur: '' });
  const { rows } = load('fr');
  assert.deepEqual(rows, [{ w: 'RAIES', p: '00000', u: '11111' }]);
  // What the dictionary said of a guess is kept, right or wrong.
  const known = [
    { w: 'RAIES', p: '22020', u: '99190' },
    { w: 'PLUIE', p: '00000', u: '11110', doubt: true },
  ];
  put('pigment:fr-5', { rows: known, cur: '' });
  assert.deepEqual(load('fr').rows, known);
  put('pigment:fr-5', { rows: [{ ...known[1], doubt: 'x' }], cur: '' });
  assert.deepEqual(load('fr').rows, []);
  assert.deepEqual(candidates(parseDictionary('PLUIEBOTTY', '', 5, 2, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), rows, 0), [1]);
});

test('damaged data is ignored, and the valid games stay', () => {
  put('pigment:fr-6', { rows: [MAISON], cur: '' });
  for (const bad of [
    '{',
    'null',
    '3',
    '{"rows":3}',
    '{"rows":[null]}',
    '{"rows":[{"w":"RAIES","p":"0011"}]}',
    '{"rows":[{"w":"<b>AB","p":"00000"}]}',
    '{"rows":[{"w":"RAIES","p":"00190"}]}',
    '{"rows":[{"w":"RAIES","p":"00110","u":"00x00"}]}',
  ]) {
    put('pigment', { words: 'fr', len: 5, exclude: null });
    store.set('pigment:fr-5', bad);
    const s = load('fr');
    assert.deepEqual([s.len, s.rows, s.cur, s.exclude], [5, [], '', { proper: true }], bad);
    show(s, 'fr', 6);
    assert.deepEqual(s.rows, [MAISON], bad);
  }
  for (const bad of ['{', '[]', '{"words":"xx","len":5}', '{"words":"toString","len":5}', '{"words":"fr","len":99}']) {
    store.set('pigment', bad);
    const s = load('fr');
    assert.deepEqual([s.words, s.len], ['fr', 5], bad);
    show(s, 'fr', 6);
    assert.deepEqual(s.rows, [MAISON], bad);
  }
});

test('a browser that keeps nothing: the games last for the visit', () => {
  const refuse = (): never => {
    throw new Error('refused');
  };
  use({ getItem: refuse, setItem: refuse });
  const s = load('fr');
  s.rows = [RAIES];
  show(s, 'fr', 6);
  show(s, 'fr', 5);
  assert.deepEqual(s.rows, [RAIES]);
});

test("the player's own words: one list per language and length, apart from the games; damaged ones ignored", async () => {
  ({ keepWord, ownWords } = await visit());
  assert.deepEqual(ownWords('fr', 5), []);
  keepWord('fr', 5, 'BLOBS', true);
  keepWord('fr', 5, 'BLOBS', true);
  keepWord('fr', 5, 'KRAFT', true);
  assert.deepEqual([ownWords('fr', 5), ownWords('fr', 6), ownWords('en', 5)], [['BLOBS', 'KRAFT'], [], []]);
  keepWord('fr', 5, 'BLOBS', false);
  assert.deepEqual(ownWords('fr', 5), ['KRAFT']);
  put('pigment:own:fr-5', { words: ['KRAFT', 'kraft', 'TROPLONG', 3] });
  assert.deepEqual(ownWords('fr', 5), ['KRAFT']);
  put('pigment:own:fr-5', { words: 'KRAFT' });
  assert.deepEqual(ownWords('fr', 5), []);
  assert.deepEqual(load('fr').rows, []);
});

test('the keyboard is automatic: each language of words has its own, whatever the page is in', () => {
  const s = load('ja');
  const own = { fr: 'azerty', en: 'qwerty', es: 'qwertyEs', pt: 'qwerty', de: 'qwertz', it: 'qwerty' };
  for (const [words, layout] of Object.entries(own)) {
    show(s, words, 5);
    assert.equal(layoutOf(s), layout, words);
    assert.deepEqual(layoutsFor(words), words === 'es' ? ['qwertyEs'] : ['qwerty', 'azerty', 'qwertz'], words);
  }
});

test('a keyboard picked for a language of words leaves the others automatic; back to automatic forgets it', async () => {
  let s = load('fr');
  pickLayout(s, 'qwerty');
  show(s, 'de', 5);
  assert.equal(layoutOf(s), 'qwertz');
  pickLayout(s, 'azerty');
  save(s);
  ({ layoutOf, load, pickLayout, save, show } = await visit());
  s = load('en');
  assert.deepEqual([s.words, layoutOf(s)], ['de', 'azerty']);
  show(s, 'fr', 5);
  assert.equal(layoutOf(s), 'qwerty');
  pickLayout(s, null);
  assert.equal(layoutOf(s), 'azerty');
  save(s);
  assert.deepEqual(load('en').layouts, { de: 'azerty' });
});

test('the single keyboard of earlier versions is kept for the language shown last; the others become automatic', () => {
  put('pigment', { words: 'fr', len: 5, layout: 'qwerty' });
  const s = load('en');
  assert.equal(layoutOf(s), 'qwerty');
  show(s, 'de', 5);
  assert.equal(layoutOf(s), 'qwertz');
  save(s);
  assert.equal('layout' in JSON.parse(store.get('pigment')!), false);
  assert.deepEqual(load('en').layouts, { fr: 'qwerty' });
});

test('a damaged keyboard is ignored, and the valid ones stay', () => {
  for (const layout of ['dvorak', 'qwertyEs', 'toString', 3, null, ['qwerty'], {}]) {
    put('pigment', { words: 'fr', len: 5, layout });
    assert.deepEqual(load('fr').layouts, {}, JSON.stringify(layout));
  }
  put('pigment', { words: 'xx', len: 5, layout: 'qwerty' });
  assert.deepEqual(load('fr').layouts, {});
  for (const layouts of ['qwerty', 3, null, [], ['qwerty']]) {
    put('pigment', { words: 'fr', len: 5, layouts });
    assert.deepEqual(load('fr').layouts, {}, JSON.stringify(layouts));
  }
  put('pigment', { words: 'fr', len: 5, layouts: { fr: 'qwerty', de: 'dvorak', es: 'qwerty', xx: 'qwerty', toString: 'qwerty' } });
  assert.deepEqual(load('fr').layouts, { fr: 'qwerty' });
});
