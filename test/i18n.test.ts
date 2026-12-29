// The page's languages: the catalogs (locales/ui/) are complete, valid ICU, and the tile keys usable.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkCatalogs } from 'descaps-common/i18n/check';
import { createI18n, LANGS } from 'descaps-common/i18n';
import { UI_CATALOGS, type UiKey } from './catalogs.ts';

test('the UI catalogs are complete and consistent in every language', () => {
  assert.deepEqual(checkCatalogs(UI_CATALOGS), []);
});

test('the keys that colour a tile: three different letters A–Z in every language', () => {
  for (const l of LANGS) {
    const keys = UI_CATALOGS[l]['tile.keys'];
    assert.match(keys, /^[A-Z]{3}$/, l);
    assert.equal(new Set(keys).size, 3, `${l}: ${keys}`);
  }
});

test('plurals and selects format in every language', () => {
  const { t } = createI18n<UiKey>(UI_CATALOGS);
  for (const l of LANGS) {
    for (const n of [0, 1, 2, 5, 21]) assert.ok(!t(l, 'panel.count', { n }).includes('{'), `${l} ${n}`);
    for (const n of [1, 1.7, 2, 5, 21]) {
      const text = t(l, 'panel.leaves', { n, left: `${n}` });
      assert.ok(text.includes(`${n}`) && !text.includes('{'), `${l}: ${text}`);
    }
    for (const n of [0, 1, 2, 5, 21]) {
      const text = t(l, 'filter.on', { n, shown: `${n}`, total: '87' });
      assert.ok(text.includes(`${n}`) && text.includes('87') && !text.includes('{'), `${l}: ${text}`);
    }
    for (const colour of ['green', 'yellow', 'either', 'none', 'grey'])
      assert.ok(t(l, 'tile.label', { letter: 'A', colour }).includes('A'), `${l} ${colour}`);
  }
});
