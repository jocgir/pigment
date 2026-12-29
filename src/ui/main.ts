// Entry point: draws the page in its language, then follows the game: typing, colouring tiles, options.
// Every listener is on the document, so drawing the page again (another language) keeps them.
import { bindLangPickers } from 'descaps-common/ui';
import { bindAppSwitchers } from 'descaps-common/ui/apps';
import { startPwa } from 'descaps-common/ui/pwa';
import type { Colour } from '../../shared/feedback.ts';
import { isBlank, noFilter, readField, type FilterField } from '../../shared/filter.ts';
import {
  addWord,
  clearColours,
  colourTile,
  confirmRow,
  doubtRow,
  excludedFlags,
  gameLetter,
  remark,
  removeRow,
  restIsGrey,
  solved,
  toCheck,
  toConfirm,
  yellowOrGreen,
  type Flag,
  type Layout,
  type Row,
} from '../../shared/words.ts';
import { WORD_LANGS } from './dictionaries.ts';
import { $, say } from './dom.ts';
import { lang, onLang, setLang, tx, useLang } from './lang.ts';
import { frame } from './page.ts';
import { colourOfKey, pos, renderBoard, setPos, tileKeys } from './board.ts';
import { candidateWords, current, refilter, render, renderList, showFilter, showMore, suggest, update } from './results.ts';
import { keepWord, load, pickLayout, remember, save, show, undo, type State } from './state.ts';

const s: State = load(lang());

const app = $('app');
const describe = (): void => {
  document.querySelector('meta[name="description"]')?.setAttribute('content', tx('layout.description'));
  document.title = `Pigment · ${tx('layout.tagline')}`;
};
/** Draws the whole page (first visit, another language), then what the game shows. */
function draw(): void {
  app.innerHTML = frame(s);
  showFilter(s);
  describe();
  renderBoard(s);
  render(s);
  tellFound();
}
/** After a change to the word being typed: saved, and the board drawn. */
const typed = (): void => {
  save(s);
  renderBoard(s);
};
/** The word found, said under the board too: on a phone, the panel is below the keyboard. */
let told = '';
/** The word last added with tiles left to check, and the message that says so: it goes away with the last of them. */
let checking = { word: '', text: '' };
const leftToCheck = (r: Row): boolean => [...r.w].some((_, i) => toCheck(r, i) || yellowOrGreen(r, i));
function tellFound(): void {
  const word = solved(s.rows),
    text = word ? tx('found.message', { word }) : '';
  if (text) say(text);
  else if (told && $('msg').textContent === told) say('');
  told = text;
  if (checking.text && $('msg').textContent === checking.text && !s.rows.some(r => r.w === checking.word && leftToCheck(r))) say('');
  // All green, but only if the answer is in the dictionary: the player says.
  const asked = toConfirm(s.rows),
    question = asked == null ? '' : tx('confirm.question', { word: s.rows[asked].w });
  if ($('ask').textContent !== question) $('ask').textContent = question;
  $('answers').hidden = !question;
}
/** With the keyboard, the message takes the focus of the button that added the last word. */
const focusFound = (): void => {
  if (solved(s.rows)) $('found').focus();
  else if (toConfirm(s.rows) != null) $('ask').focus();
};
/** After a change to the game: saved, the board drawn, the results worked out again. */
const changed = (): Promise<void> => {
  save(s);
  renderBoard(s);
  tellFound();
  return update(s);
};

/** The rows after a colour was set or taken back, with the « yellow or green » tiles the possible words tell. */
const marked = (rows: Row[]): Row[] => {
  const d = current();
  return d ? remark(d, rows, excludedFlags(WORD_LANGS[s.words], s.exclude)) : rows;
};

// Adding a word: the tiles that every possible word colours the same way are filled in, those that none colours grey are
// « yellow or green »; the others are left to check.
function commit(word: string): void {
  if (solved(s.rows)) return;
  const d = current();
  remember(s);
  s.rows = addWord(s.rows, word, candidateWords());
  s.cur = '';
  setPos(null);
  const row = s.rows[s.rows.length - 1],
    n = [...word].filter((_, i) => !toCheck(row, i) && !yellowOrGreen(row, i)).length,
    k = tileKeys();
  say(
    d && !d.set.has(word)
      ? tx('msg.notInDictionary', { word })
      : n === s.len
        ? toConfirm(s.rows) == null
          ? tx('msg.allCertain')
          : ''
        : n
          ? tx('msg.someCertain', { n })
          : tx('msg.howToColour', k),
  );
  checking = { word, text: n && n < s.len ? tx('msg.someCertain', { n }) : '' };
  void changed();
}

function key(k: string): void {
  if (solved(s.rows)) {
    tellFound();
    return;
  }
  const L = s.len,
    c = s.cur;
  if (k === 'Enter') {
    if (c.length !== L) {
      say(tx('msg.needLetters', { n: L }));
      return;
    }
    commit(c);
    return;
  }
  if (k === 'Backspace') {
    s.cur = pos != null ? c.slice(0, pos) + c.slice(pos + 1) : c.slice(0, -1);
    typed();
    return;
  }
  if (k === 'ArrowLeft') {
    setPos(Math.max(0, (pos ?? c.length) - 1));
    renderBoard(s);
    return;
  }
  if (k === 'ArrowRight') {
    setPos(pos == null || pos + 1 >= c.length ? null : pos + 1);
    renderBoard(s);
    return;
  }
  const letter = gameLetter(k, WORD_LANGS[s.words].letters);
  if (!letter) return;
  if (pos != null) {
    s.cur = c.slice(0, pos) + letter + c.slice(pos + 1);
    setPos(pos + 1 >= s.cur.length ? null : pos + 1);
  } else if (c.length < L) s.cur += letter;
  typed();
  say('');
}

/** Sets a tile's colour, and what it tells of the other guesses; `next` moves to the following tile, `keyboard` keeps the focus on the board. */
function setTile(ri: number, i: number, v: Colour, next = false, keyboard = false): void {
  const r = s.rows[ri];
  if (!r || (+r.p[i] === v && !next)) return;
  remember(s);
  s.rows = marked(colourTile(s.rows, ri, i, v));
  const fi = next && i < r.w.length - 1 ? i + 1 : i;
  void changed().then(() => {
    const n = document.querySelector<HTMLElement>(`.tile[data-r="${ri}"][data-i="${fi}"]`);
    if (n && keyboard) n.focus();
    document.querySelector(`.tile[data-r="${ri}"][data-i="${i}"]`)?.classList.add('pop');
  });
}

document.addEventListener('keydown', e => {
  const t = e.target as HTMLElement;
  // Nothing is typed on the board from the settings, wherever the focus is.
  if ($<HTMLDialogElement>('settings').open) return;
  // Done with the filter: the next letters are for the board, and a phone puts its keyboard away.
  if (e.key === 'Enter' && t.dataset?.filter && !e.isComposing) t.blur();
  if (t.closest?.('input,select,textarea,[data-lang-picker],[data-app-switcher]') || e.metaKey || e.ctrlKey || e.altKey) return;
  // These buttons take their own Enter, which does not validate the word typed.
  if (e.key === 'Enter' && t.closest?.('.acts button, #confirm button, #help button, #own button, #own a, #filter button, #open-settings'))
    return;
  const tile = t.closest?.<HTMLElement>('.tile[data-r]');
  if (tile) {
    const ri = +tile.dataset.r!,
      ti = +tile.dataset.i!;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setTile(ri, ti, ((+s.rows[ri].p[ti] + 1) % 3) as Colour, false, true);
      return;
    }
    const colour = colourOfKey(e.key);
    if (colour != null) {
      e.preventDefault();
      setTile(ri, ti, colour, true, true);
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      document.querySelector<HTMLElement>(`.tile[data-r="${ri}"][data-i="${ti + (e.key === 'ArrowRight' ? 1 : -1)}"]`)?.focus();
      return;
    }
  }
  // Once the word is found, there is nothing to validate: Enter presses the button that has the focus.
  if (e.key === 'Enter' && solved(s.rows) && t.closest?.('button, a')) return;
  if (['Enter', 'Backspace', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    key(e.key);
    return;
  }
  if (e.key.length === 1) key(e.key);
});

document.addEventListener('click', e => {
  const t = e.target as Element,
    me = e as MouseEvent;
  const k = t.closest<HTMLElement>('#kb button');
  if (k) {
    key(k.dataset.k!);
    if (me.detail === 0) focusFound();
    return;
  }
  if (t.closest('#open-settings')) {
    $<HTMLDialogElement>('settings').showModal();
    document.querySelector<HTMLElement>('#settings input:checked')?.focus();
    return;
  }
  // The dialog itself is only clicked around its content, on the backdrop.
  if (t.id === 'settings') {
    (t as HTMLDialogElement).close();
    return;
  }
  const del = t.closest<HTMLElement>('[data-del]');
  if (del) {
    remember(s);
    s.rows = marked(removeRow(s.rows, +del.dataset.del!));
    void changed();
    return;
  }
  const rest = t.closest<HTMLElement>('[data-rest]');
  if (rest) {
    const ri = +rest.dataset.rest!;
    remember(s);
    s.rows = marked(restIsGrey(s.rows, ri));
    say('');
    void changed();
    // With the keyboard, on to the next guess to settle, else to this one's tiles.
    if (me.detail === 0)
      (document.querySelector<HTMLElement>('[data-rest]') ?? document.querySelector<HTMLElement>(`.tile[data-r="${ri}"]`))?.focus();
    return;
  }
  const answer = t.closest<HTMLElement>('[data-answer]'),
    asked = toConfirm(s.rows);
  if (answer && asked != null) {
    const yes = answer.dataset.answer === 'yes';
    remember(s);
    s.rows = marked((yes ? confirmRow : doubtRow)(s.rows, asked));
    say(yes ? '' : tx('confirm.enter'));
    void changed();
    if (me.detail === 0) {
      if (yes) focusFound();
      else
        (
          document.querySelector<HTMLElement>(`.tile.u[data-r="${asked}"]`) ??
          document.querySelector<HTMLElement>(`.tile[data-r="${asked}"]`)
        )?.focus();
    }
    return;
  }
  const typed = t.closest<HTMLElement>('.tile[data-c]');
  if (typed) {
    const i = +typed.dataset.c!;
    setPos(i < s.cur.length ? i : null);
    renderBoard(s);
    if (pos != null) say(tx('msg.replace'));
    return;
  }
  const tile = t.closest<HTMLElement>('.tile[data-r]');
  if (tile) {
    const ri = +tile.dataset.r!,
      i = +tile.dataset.i!,
      cur = +s.rows[ri].p[i];
    if (me.detail === 0) {
      setTile(ri, i, ((cur + 1) % 3) as Colour, false, true);
      return;
    }
    const b = tile.getBoundingClientRect(),
      want = me.clientX < b.left + b.width / 2 ? 2 : 1;
    setTile(ri, i, cur === want ? 0 : want);
    return;
  }
  const pick = t.closest<HTMLElement>('#sug button[data-w], #list button[data-w], #help button[data-w]');
  if (pick && pick.dataset.w!.length === s.len) {
    commit(pick.dataset.w!);
    if (me.detail === 0) focusFound();
    $('board').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return;
  }
  // A tile whose colour may be wrong: shown on the board, ready for its colour.
  const point = t.closest<HTMLElement>('[data-point]');
  if (point) {
    const [ri, i] = point.dataset.point!.split(',');
    document.querySelector('.tile.point')?.classList.remove('point');
    const tile = document.querySelector<HTMLElement>(`.tile[data-r="${ri}"][data-i="${i}"]`);
    tile?.classList.add('point');
    tile?.focus({ preventScroll: true });
    tile?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return;
  }
  // The player's own words: not a move of the game, so « Undo » does not touch them.
  const own = t.closest<HTMLElement>('[data-keep], [data-forget]');
  if (own) {
    const { keep, forget } = own.dataset;
    keepWord(s.words, s.len, (keep ?? forget)!, keep != null);
    void update(s).then(() => {
      if (me.detail === 0) (keep != null ? $('found') : (document.querySelector<HTMLElement>('[data-forget]') ?? $('rare'))).focus();
    });
    return;
  }
  // Not a move of the game either.
  if (t.closest('#clear-filter')) {
    s.filter = noFilter();
    save(s);
    refilter(s);
    showFilter(s, true);
    if (me.detail === 0) $('filter-with').focus();
    return;
  }
  if (t.closest('#more')) {
    showMore(s);
    return;
  }
  if (t.closest('#undo')) {
    const { words, len } = s;
    if (!undo(s)) {
      say(tx('msg.nothingToUndo'));
      return;
    }
    setPos(null);
    say('');
    if (s.words !== words) draw();
    else if (s.len !== len) $<HTMLSelectElement>('len').value = `${s.len}`;
    void changed();
    return;
  }
  // The same buttons are with the message of the word found, which goes away: with the keyboard, the focus goes on.
  const next = me.detail === 0 && t.closest('[data-do]');
  if (t.closest('#clear-colours, [data-do="clear-colours"]')) {
    if (!s.rows.length && isBlank(s.filter)) return;
    remember(s, true);
    s.rows = clearColours(s.rows);
    s.filter = noFilter();
    say(s.rows.length ? tx('msg.coloursCleared') : '');
    void changed();
    if (next) document.querySelector<HTMLElement>('.tile[data-r]')?.focus();
    return;
  }
  if (t.closest('#reset, [data-do="reset"]')) {
    remember(s, true);
    s.rows = [];
    s.cur = '';
    s.filter = noFilter();
    setPos(null);
    say(tx('msg.newGame'));
    void changed();
    if (next) $('reset').focus();
  }
});

document.addEventListener('change', e => {
  const t = e.target as HTMLInputElement;
  if (t.dataset.exclude) {
    s.exclude[t.dataset.exclude as Flag] = t.checked;
    void changed();
    return;
  }
  // Left: the field shows what was read of it.
  if (t.dataset.filter) {
    showFilter(s, true);
    return;
  }
  if (t.name === 'layout') {
    pickLayout(s, (t.value || null) as Layout | null);
    save(s);
    renderBoard(s);
    return;
  }
  switch (t.id) {
    case 'hard':
      s.hard = t.checked;
      save(s);
      suggest(s);
      break;
    case 'rare':
      s.rare = t.checked;
      save(s);
      renderList(s);
      break;
    case 'len':
      show(s, s.words, +t.value);
      setPos(null);
      say('');
      void changed();
      break;
    case 'words': {
      // The same length when the language has it, else its first.
      const { lengths } = WORD_LANGS[t.value];
      show(s, t.value, lengths[s.len] ? s.len : +Object.keys(lengths)[0]);
      setPos(null);
      draw();
      say('');
      void changed();
      break;
    }
  }
});
document.addEventListener('input', e => {
  const { dataset, value } = e.target as HTMLInputElement;
  const field = dataset.filter as FilterField | undefined;
  if (!field) return;
  const read = readField(field, value, WORD_LANGS[s.words].letters);
  if (read === s.filter[field]) return;
  s.filter = { ...s.filter, [field]: read };
  save(s);
  refilter(s);
});

let rt: ReturnType<typeof setTimeout> | undefined;
addEventListener('resize', () => {
  clearTimeout(rt);
  rt = setTimeout(() => renderBoard(s), 100);
});

// The language menu: the page is drawn again in the chosen language; the game stays as it is.
bindAppSwitchers();
bindLangPickers(async l => {
  await setLang(l);
  draw();
});
await useLang(lang());
draw();
void update(s);
// Installable: the service worker (dist/sw.js), the « new version » bar, the manifest in the page's language.
const pwa = startPwa({ lang: lang(), name: 'Pigment', classes: { button: 'btn sm', secondary: 'btn ghost sm' } });
onLang(l => pwa.setLang(l));
