// What the game leaves possible: the count, the best next words (scored in a worker), the list of possible words and
// the map of letters by position. update() works it out again after a change; render() draws it again in another
// language without working anything out.
import { FILTER_FIELDS, isBlank, readField, sift, type FilterEffect } from '../../shared/filter.ts';
import { knownOf, tilesToCheck, type Tile } from '../../shared/help.ts';
import { candidates, excludedFlags, FLAGS, solved, withWords, type Dictionary } from '../../shared/words.ts';
import { barShares, rankGuesses, type Scored } from '../../shared/entropy.ts';
import { WORD_LANGS, dictionary } from './dictionaries.ts';
import { $, esc, num, pct } from './dom.ts';
import { formatList } from 'descaps-common/i18n';
import { h, lang, tx } from './lang.ts';
import { filterExample } from './page.ts';
import { ownWords, type State } from './state.ts';

/** The worker's code (src/ui/worker.ts), bundled as a string by scripts/build-ui.mjs. */
declare const WORKER_SOURCE: string;
let workerUrl: string | null = null;

/** A suggestion: the word, how many words it leaves on average (null when only its chance matters), whether it may be
 * the answer, how likely, and the score that its bar shows. */
interface Suggestion {
  w: string;
  left: number | null;
  possible: boolean;
  chance: number;
  score: number;
}

let dict: Dictionary | null = null;
/** The dictionary of the current language and length, once loaded. */
export const current = (): Dictionary | null => dict;
let loadedKey = '';
/** The indexes of the possible words, most common first, whatever the filter. */
let cands: number[] = [];
/** Those that the filter keeps: what the page shows, and what the next words are scored against. */
let kept: readonly number[] = [];
let effect: FilterEffect = 'off';
/** Whether the filter alone leaves no word. */
const emptied = (): boolean => effect === 'none' || effect === 'long';
/** When no word fits: those that would with the kinds of words left out, and the tiles that keep every word out. */
let help: { excluded: number[]; tiles: Tile[] } | null = null;
let suggestions: Suggestion[] | null = null;
let worker: Worker | null = null;
let shown = 200;
let failed = false;

const wordsOf = (idx: readonly number[]): string[] => idx.map(i => dict!.words[i]);
/** The possible words, for the tiles that are certain when a word is added: the filter tells nothing of them. */
export const candidateWords = (): string[] => (dict ? wordsOf(cands) : []);

/** Once a guess is all green, the word found takes the place of the suggestions, and the list adds nothing. */
function renderFound(s: State): void {
  const word = solved(s.rows),
    text = word ? tx('found.message', { word }) : '';
  // Only when it changes: screen readers say it each time.
  if ($('found').textContent !== text) $('found').textContent = text;
  $('next').hidden = !word;
  $('remember').hidden = !word || !dict || dict.set.has(word);
  if (word) {
    $('missing').textContent = tx('own.missing', { word });
    $('keep').dataset.keep = word;
    $<HTMLAnchorElement>('propose').href = proposal(s, word);
  }
  $('best').hidden = !!word || !!help || emptied();
}

/** The page of descaps-words that opens an issue for a missing word: nothing is sent until the player sends it there. */
const proposal = (s: State, word: string): string =>
  `https://github.com/jocgir/descaps-words/issues/new?${new URLSearchParams({ title: `Missing word: ${word} (${s.words})`, body: `Word: ${word}\nLanguage: ${s.words}\nLength: ${s.len}\n` })}`;

/** When no word fits, what may help: the words of the kinds left out, the colours to check, what is known of the word. */
function renderHelp(s: State): void {
  const text = help ? tx('help.none') : '';
  if ($('nofit').textContent !== text) $('nofit').textContent = text;
  $('help').hidden = !help;
  if (!help || !dict) return;
  const d = dict,
    { excluded, tiles } = help,
    known = knownOf(s.rows, s.len),
    kinds = WORD_LANGS[s.words].flags.filter(f => s.exclude[f]);
  const section = (title: string, html: string): string => `<h3>${title}</h3>${html}`;
  const parts: string[] = [];
  if (excluded.length)
    parts.push(
      section(
        h('help.excluded'),
        `<div class="picks">${excluded
          .map(i => {
            const names = kinds.filter(f => d.flags[i] & FLAGS[f]).map(kind => tx('help.kind', { kind }));
            return `<button data-w="${esc(d.words[i])}">${esc(d.words[i])} <small>${esc(formatList(lang(), names))}</small></button>`;
          })
          .join('')}</div>`,
      ),
    );
  if (tiles.length)
    parts.push(
      section(
        h('help.tiles'),
        `<div class="picks">${tiles
          .map(({ row, i }) => {
            const { w } = s.rows[row];
            return `<button data-point="${row},${i}">${h('help.tile', { word: w, letter: w[i], place: num(i + 1) })}</button>`;
          })
          .join('')}</div>`,
      ),
    );
  const has = known.has.map(({ letter, not }) =>
    not.length
      ? tx('help.letter', {
          letter,
          places: formatList(
            lang(),
            not.map(i => num(i + 1)),
          ),
        })
      : letter,
  );
  if (has.length || known.without.length || known.places.some(c => c))
    parts.push(
      section(
        h('help.known'),
        `<p class="known">${known.places.map(c => esc(c ?? '_')).join(' ')}</p>${has.length ? `<p>${h('help.with', { letters: has.join(' · ') })}</p>` : ''}${known.without.length ? `<p>${h('help.without', { letters: known.without.join(' ') })}</p>` : ''}`,
      ),
    );
  $('ways').innerHTML = parts.join('');
}

/** The player's own words of this language and length, each with a way to forget it or to propose it. */
function renderOwn(s: State): void {
  const own = ownWords(s.words, s.len);
  $('own').hidden = !own.length;
  $('ownlist').innerHTML = own
    .map(
      w =>
        `<li><b>${esc(w)}</b> <a href="${esc(proposal(s, w))}" target="_blank" rel="noopener">${h('own.propose')}</a> <button class="rm" data-forget="${esc(w)}" aria-label="${h('own.forget', { word: w })}">×</button></li>`,
    )
    .join('');
}

/** Works out everything again from the state (after a move, an option, another language or length). */
export async function update(s: State): Promise<void> {
  stopWorker();
  showFilter(s);
  const key = `${s.words}-${s.len}`;
  if (loadedKey !== key) {
    dict = null;
    cands = [];
    kept = [];
    effect = 'off';
    help = null;
    suggestions = null;
    failed = false;
    renderCount();
    $('sug').innerHTML = `<li class="hint left">${h('panel.loading')}</li>`;
    $('list').innerHTML = '';
    $('heat').innerHTML = '';
    $('more').hidden = true;
    bar(0);
  }
  renderFound(s);
  renderHelp(s);
  renderOwn(s);
  let d: Dictionary;
  try {
    d = withWords(await dictionary(s.words, s.len), ownWords(s.words, s.len));
  } catch {
    if (`${s.words}-${s.len}` !== key) return;
    failed = true;
    loadedKey = '';
    renderCount();
    $('sug').innerHTML = `<li class="hint left">${h('panel.loadFailed')}</li>`;
    return;
  }
  if (`${s.words}-${s.len}` !== key) return;
  dict = d;
  loadedKey = key;
  failed = false;
  const out = excludedFlags(WORD_LANGS[s.words], s.exclude);
  cands = candidates(d, s.rows, out);
  // Worked out only when nothing fits; the words are the most common first.
  help =
    cands.length || solved(s.rows)
      ? null
      : { excluded: out ? candidates(d, s.rows, 0).slice(0, 12) : [], tiles: tilesToCheck(d, s.rows, out).slice(0, 3) };
  refilter(s);
}

/** Puts the filter in its fields; a field that already says the same is left as it is typed. */
export function showFilter(s: State, tidy = false): void {
  for (const f of FILTER_FIELDS) {
    const field = $<HTMLInputElement>(`filter-${f}`);
    if (tidy || readField(f, field.value, WORD_LANGS[s.words].letters) !== s.filter[f]) field.value = s.filter[f];
    field.placeholder = filterExample(f, s.len);
  }
  $('clear-filter').hidden = isBlank(s.filter);
}

/** Works out again what the filter keeps of the possible words, and the next words from it. */
export function refilter(s: State): void {
  showFilter(s);
  if (!dict) return;
  ({ kept, effect } = sift(dict, cands, s.rows, s.filter, s.len));
  shown = 200;
  suggestions = null;
  render(s);
  suggest(s);
}

/** Draws the results again as they are (after the page's language changed). */
export function render(s: State): void {
  renderCount();
  renderFound(s);
  renderHelp(s);
  renderOwn(s);
  if (!dict) {
    if (!failed) $('sug').innerHTML = `<li class="hint left">${h('panel.loading')}</li>`;
    return;
  }
  renderList(s);
  renderHeat(s);
  if (suggestions) renderSuggestions();
  else if (worker) $('sug').innerHTML = `<li class="hint left">${h('panel.computing')}</li>`;
}

/** How many words are possible, and what the filter does to them. */
function renderCount(): void {
  const n = kept.length,
    total = num(cands.length);
  const text = {
    off: () => '',
    on: () => tx('filter.on', { n, shown: num(n), total }),
    none: () => tx('filter.none', { total }),
    long: () => tx('filter.long'),
  }[effect]();
  if ($('filter-state').textContent !== text) $('filter-state').textContent = text;
  if (!dict) {
    $('count').textContent = failed ? '—' : '…';
    $('countlbl').textContent = '';
    return;
  }
  $('count').textContent = num(n);
  $('countlbl').textContent = tx('panel.count', { n });
}

const bar = (share: number): void => {
  ($('prog').firstElementChild as HTMLElement).style.width = `${share * 100}%`;
};

export function renderList(s: State): void {
  if (!dict) return;
  const d = dict,
    off = solved(s.rows) ? ' disabled' : '';
  const f = kept.filter(i => s.rare || i < d.common);
  const total = kept.reduce((t, i) => t + d.weights[i], 0) || 1;
  $('listinfo').textContent =
    f.length === cands.length ? tx('list.sorted') : tx('list.filtered', { shown: num(f.length), total: num(cands.length) });
  const none = emptied() ? 'filter.nothing' : kept.length ? 'list.onlyRare' : 'list.none';
  $('list').innerHTML =
    f
      .slice(0, shown)
      .map(i => {
        const p = d.weights[i] / total;
        return `<button class="${i >= d.common ? 'r' : ''}" data-w="${esc(d.words[i])}"${off}>${esc(d.words[i])}${p >= 0.005 ? `<small>${pct(p, p < 0.1 ? 1 : 0)}</small>` : ''}</button>`;
      })
      .join('') || `<p class="hint left">${h(none)}</p>`;
  $('more').hidden = f.length <= shown;
  $('more').textContent = tx('list.more', { n: f.length - shown });
}
export const showMore = (s: State): void => {
  shown += 400;
  renderList(s);
};

function renderHeat(s: State): void {
  const d = dict!,
    L = s.len,
    m: Record<string, number[]> = {};
  const total = kept.reduce((t, i) => t + d.weights[i], 0) || 1;
  for (const i of kept) {
    const w = d.words[i];
    for (let k = 0; k < L; k++) (m[w[k]] ??= new Array(L).fill(0))[k] += d.weights[i];
  }
  const letters = Object.keys(m)
    .map(c => [c, m[c].reduce((a, b) => a + b, 0)] as const)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14);
  $('heat').innerHTML =
    `<tr><th></th>${Array.from({ length: L }, (_, i) => `<th>${num(i + 1)}</th>`).join('')}</tr>` +
    letters
      .map(
        ([c]) =>
          `<tr><td class="l">${esc(c)}</td>${m[c]
            .map(v => {
              const p = v / total;
              return `<td style="background:color-mix(in srgb,var(--g) ${Math.round(p * 100)}%,var(--soft));color:${p > 0.55 ? '#fff' : 'var(--ink)'}">${p >= 0.005 ? num(Math.round(p * 100)) : ''}</td>`;
            })
            .join('')}</tr>`,
      )
      .join('');
}

function stopWorker(): void {
  worker?.terminate();
  worker = null;
}

/** Scores the next guesses in the worker, then shows the ten best. */
export function suggest(s: State): void {
  stopWorker();
  const d = dict;
  if (!d) return;
  if (kept.length === 0 || solved(s.rows)) {
    $('sug').innerHTML = '';
    bar(0);
    suggestions = [];
    return;
  }
  if (kept.length <= 2) {
    const total = kept.reduce((t, i) => t + d.weights[i], 0);
    suggestions = kept.map(i => {
      const chance = d.weights[i] / total;
      return { w: d.words[i], left: null, possible: true, chance, score: chance };
    });
    renderSuggestions();
    bar(1);
    return;
  }
  // Scored against the most common candidates (the list is sorted by frequency), with guesses from them and from the
  // common words (none of the kinds left out: a game would not take them as a guess); in hard mode, only possible words.
  const ev = kept.slice(0, 2500),
    possible = new Set(kept);
  let pool: number[];
  if (s.hard) pool = kept.slice(0, 2500);
  else {
    const p = new Set(kept.slice(0, 1200)),
      out = excludedFlags(WORD_LANGS[s.words], s.exclude);
    for (let i = 0; i < d.common && p.size < 3200; i++) if (!(d.flags[i] & out)) p.add(i);
    pool = [...p];
  }
  const totalW = kept.reduce((t, i) => t + d.weights[i], 0);
  bar(0.02);
  $('sug').innerHTML = `<li class="hint left">${h('panel.computing')}</li>`;
  workerUrl ??= URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }));
  const me = new Worker(workerUrl),
    key = loadedKey,
    n = kept.length;
  worker = me;
  me.onmessage = (e: MessageEvent<{ p?: number; done?: Scored[] }>) => {
    if (me !== worker || loadedKey !== key) {
      me.terminate();
      return;
    }
    if (e.data.p != null) {
      bar(Math.max(0.02, e.data.p));
      return;
    }
    suggestions = rankGuesses(e.data.done!, n, ev.length, g => (possible.has(pool[g]) ? d.weights[pool[g]] / totalW : 0))
      .slice(0, 10)
      .map(({ index, ...r }) => ({ ...r, w: d.words[pool[index]], possible: possible.has(pool[index]) }));
    renderSuggestions();
    bar(1);
    stopWorker();
  };
  me.postMessage({
    length: s.len,
    letters: WORD_LANGS[s.words].letters,
    candidates: wordsOf(ev).join(''),
    weights: new Float64Array(ev.map(i => d.weights[i])),
    guesses: wordsOf(pool).join(''),
  });
}

/** What a suggestion is worth: « leaves ~18 words · 3% chance ». */
function worth({ left, possible, chance }: Suggestion): string[] {
  // The smallest share shown is 1%: below, « < 1% », as 0% would say that the word cannot be the answer.
  const odds = possible ? tx('panel.chance', { chance: chance < 0.005 ? `< ${pct(0.01)}` : pct(chance) }) : tx('panel.never');
  if (left === null) return [odds];
  const n = left < 10 ? Math.round(left * 10) / 10 : Math.round(left);
  return [tx('panel.leaves', { n, left: num(n, Number.isInteger(n) ? 0 : 1) }), odds];
}

function renderSuggestions(): void {
  const list = suggestions ?? [],
    bars = barShares(
      list.map(r => r.score),
      kept.length,
    );
  $('sug').innerHTML = list
    .map((r, k) => {
      const dot = r.possible ? `<span class="c" title="${h('panel.possible')}"></span>` : '',
        values = worth(r).map(text => `<span>${esc(text)}</span>`);
      return `<li><button data-w="${esc(r.w)}"><span class="n">${num(k + 1)}</span><span class="w">${esc(r.w)}${dot}</span><span class="bar"><i style="width:${bars[k] * 100}%"></i></span><span class="v">${values.join(' · ')}</span></button></li>`;
    })
    .join('');
}
