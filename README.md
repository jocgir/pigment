# Pigment: the Wordle solver

*Français : [LISEZMOI.md](LISEZMOI.md)*

Copy your Wordle game tile by tile: Pigment lists the words still possible, most likely first, and suggests the best next word by entropy. Words in **French, English, Spanish, Portuguese, German and Italian**, 4 to 11 letters; the page itself is in the twelve languages of the descaps.ca apps.

- **No fields to fill in**: type a word, then click the left half of a tile for green, the right half for yellow. Doubled letters are handled exactly as in the game. When a suggested word is added, the colours that are already certain are filled in.
- **Ranked by real usage**: the likely answer comes first, with its estimated chance.
- **The next word by entropy**: the one that, on average, rules out the most candidates (computed in a worker, off the page's thread).
- **Kinds of words left out** for games that refuse them as answers: plurals, conjugated verbs, feminines (French) and proper nouns, as far as each language's dictionary knows them.
- **No account, nothing sent**: the game stays in the browser (localStorage). Pigment uses the code shared by the descaps.ca apps ([descaps-common](https://github.com/jocgir/descaps-common): languages, language menu, installable app) but is not one of the signed-in apps: no account, no database, not in their app switcher.
- **Installable** on a phone or a computer, and usable offline once opened.

Pigment is free software ([AGPL-3.0](LICENSE)). The word lists have their own licences: see [Dictionaries](#dictionaries).

## Layout

- `src/ui/`: the page, in TypeScript, bundled by esbuild into `public/app.js`:
  `main.ts` (entry point, every listener), `page.ts` (the frame, drawn again when the language changes), `board.ts` (the board and the keyboard), `results.ts` (the count, the suggestions, the list, the letter map), `state.ts` (the game, kept in this browser, and undo), `dictionaries.ts` (loading the words), `lang.ts` (the page's language), `worker.ts` (the worker that scores the guesses), `dom.ts`;
- `shared/`: what the page and the tests share: `feedback.ts` (a guess's colours, certain tiles), `words.ts` (dictionaries, flags, keyboards, candidates, the list's filter), `entropy.ts` (scoring guesses);
- `locales/ui/<lang>.json`: every sentence of the page, in ICU MessageFormat; French is the source;
- `public/`: `index.html`, `style.css`, the icons, and `dict/` (the dictionaries and `meta.json`);
- `scripts/`: `build.mjs` (dist/ for deployment), `build-ui.mjs` (the bundle), `pwa.mjs` (the installable app), `dict/` (building the dictionaries);
- `test/`: the tests.

Code, comments and names are in English; only LISEZMOI.md is in French.

## Try it locally

```bash
npm install
npm run dev        # http://localhost:8794
```

`npm run dev` bundles the page and serves `public/` with Wrangler. After a change to `src/ui/`, run `npm run build:ui` again (or `node scripts/build-ui.mjs --watch`).

## Tests

```bash
npm run typecheck
npm test
```

They check the game's colours (doubled letters), the certain tiles, the list's filter, the letters typed (accents folded, Ñ kept in Spanish), the entropy, the catalogs of every language, every dictionary against `meta.json`, and the installable app.

## Deploy

```bash
npm run deploy
```

Builds `dist/` (the page with hashed file names, the manifests, the service worker) and deploys it to the Cloudflare Pages project « pigment ». No database and no secret: `wrangler.toml` is all it needs.

## Dictionaries

Each language and length has two files in `public/dict/`: `<lang>-<L>.txt`, every word concatenated, most common first, and `<lang>-<L>.f.txt`, one character per word whose code minus 48 is its flags: 1 feminine, 2 plural, 4 conjugated verb, 8 proper noun. `meta.json` says what each language has: its letters, its keyboard, the flags it knows, examples of them, its sources, the first game shown, and, per length, how many words and how many are common.

- **French**: Lexique 3.83 (CC BY-SA 4.0) and Project Gutenberg's list; **English**: ENABLE (public domain) and OpenSubtitles frequencies. Their proper nouns come from LibreOffice's dictionaries (`scripts/dict/proper-nouns.mjs`).
- **Spanish, Portuguese, German, Italian**: the OpenSubtitles 2018 frequencies of [FrequencyWords](https://github.com/hermitdave/FrequencyWords) (CC BY-SA 4.0), checked against [LibreOffice's Hunspell dictionaries](https://github.com/LibreOffice/dictionaries). `scripts/dict/build.mjs` explains how words and flags are chosen; to build them again:

```bash
brew install hunspell
# sources/ (git-ignored): the frequency lists and the Hunspell dictionaries, as build.mjs's header says
node scripts/dict/build.mjs es pt it de   # German last: it borrows the others' proper nouns
```

The flags are as good as their sources: Portuguese and Italian have no « conjugated verb » option, as their Hunspell dictionaries cannot tell a noun from a verb form; German proper nouns are those the other languages know.

### Shared with Ensemble

[Ensemble](https://github.com/jocgir/ensemble), the word game of descaps.ca, takes its words from these dictionaries: its accepted guesses are Pigment's lists, and its answers the common words with no flag. Pigment is their source: a dictionary is changed here, then Ensemble builds its lists again from it, so a word Ensemble takes is a word Pigment knows.

## Adding a language

- **For the page**: add its catalog to `locales/ui/` (the tests say what is missing) once descaps-common knows the language.
- **For the words**: build its two files per length (a frequency list and a Hunspell dictionary are enough: add it to `LANGS` in `scripts/dict/build.mjs`), then describe it in `meta.json`. The tests check the files against it.
