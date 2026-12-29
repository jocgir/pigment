# Pigment: the Wordle solver

*Français : [LISEZMOI.md](LISEZMOI.md)*

Copy your Wordle game tile by tile: Pigment lists the words still possible, most likely first, and suggests the best next word by entropy. Words in **French, English, Spanish, Portuguese, German and Italian**, 4 to 11 letters; the page itself is in the twelve languages of the descaps.ca apps.

- **No fields to fill in**: type a word, then click the left half of a tile for green, the right half for yellow. Doubled letters are handled exactly as in the game. When a word is added, the colours that are already certain are filled in, and a tile that no possible word colours grey is marked « yellow or green ».
- **Several boards at once** (Dordle, Quordle…): « Clear colours » keeps the guesses and removes their colours, to enter those of the next board on the same words. The tiles are then hollow, not entered yet: they rule nothing out, so that the list is right from the first colour. When the rest of a guess is grey, one click on its ✓ (« The rest is grey ») says so. A word added normally does not change: its tiles without a colour count as grey.
- **A green tile fills in the other guesses**: the same letter in the same place turns green, and a guess that has it only elsewhere gets it in yellow. Only the tiles still to check (a small dot) or not entered yet are filled in, and taking the green off takes back what came from it.
- **So does a yellow tile**, in the guesses that have the letter only once: yellow in the same place, « yellow or green » elsewhere (a badge half green, half yellow). The possible words accept both colours for such a tile, until it gets its own.
- **Once a guess is all green, the word is found**: no more words can be added, and « Clear colours » (the next board) or « Clear all » (a new game) are offered. Correcting a tile opens the board again, with the word that was being typed. When only the dictionary makes the guess all green, Pigment first asks whether the game shows it too, since the answer may be missing from the dictionary: « No » puts those tiles back to check, and so does changing one of them.
- **When no word fits**, Pigment says so and helps: the words of the kinds left out that would fit, the tiles whose colour alone keeps every word out, and what is known of the word without the dictionary. A word found that is missing from the dictionary can be remembered: it counts from then on, in this browser only, and can be removed. A link opens an issue on descaps-words with the word filled in; nothing is sent until you send it there.
- **Ranked by real usage**: the likely answer comes first, with its estimated chance.
- **The best next words**, ranked by how much each cuts down the list on average (its entropy, in bits: one bit halves the possible words) plus its chance of being the answer (computed in a worker, off the page's thread). Each shows how many words it leaves and that chance; its bar follows the order.
- **Kinds of words left out** for games that refuse them as answers: plurals, conjugated verbs, feminines (French) and proper nouns, as far as each language's dictionary knows them.
- **A letter filter**, under the number of possible words: letters the word has (« With », in any order; `EE` for at least two E), letters it has not (« Without »), and letters at given places (« Pattern », as `?A??E`; places missing at the end may be any letter). It applies to the count, the best next words, the list and the letter map. It is a hypothesis: it colours no tile, never makes the word found, and when it alone leaves no word, Pigment says so and offers to clear it.
- **One game per language and length**: changing either shows its game as it was left, down to the word being typed and the filter. « Clear colours » and « Clear all » remove the filter; undoing them brings it back.
- **No account, nothing sent**: the games stay in the browser (localStorage). Pigment uses the code shared by the descaps.ca apps ([descaps-common](https://github.com/jocgir/descaps-common): languages, language menu, installable app, the app switcher on its logo) but is not one of the signed-in apps: no account, no database. Its logo opens the menu of the other apps; none of them lists Pigment.
- **Installable** on a phone or a computer, and usable offline once opened.

Pigment is free software ([AGPL-3.0](LICENSE)). The word lists come from [descaps-words](https://github.com/jocgir/descaps-words), with their own licences.

## Layout

- `src/ui/`: the page, in TypeScript, bundled by esbuild into `public/app.js`:
  `main.ts` (entry point, every listener), `page.ts` (the frame and the settings, drawn again when the language changes), `board.ts` (the board and the keyboard), `results.ts` (the count, what the filter keeps, the suggestions or the word found, the list, the letter map), `state.ts` (the games, one per language and length, kept in this browser, the keyboard picked for each language of words, the player's own words, and undo), `dictionaries.ts` (loading the words), `lang.ts` (the page's language), `worker.ts` (the worker that scores the guesses), `dom.ts`;
- `shared/`: what the page and the tests share: `feedback.ts` (a guess's colours, what is certain of a word being added), `words.ts` (dictionaries, flags, keyboards, candidates, what a green or yellow tile tells of the other guesses, whether the word is found, the player's own words), `filter.ts` (the player's filter on the possible words), `help.ts` (what to tell the player when no word fits), `langs.ts` (how each language of words is played: its keyboard, its examples), `entropy.ts` (scoring guesses, ranking them);
- `locales/ui/<lang>.json`: every sentence of the page, in ICU MessageFormat; French is the source;
- `public/`: `index.html`, `style.css`, the icons; `dict/` is copied there from descaps-words by the build;
- `scripts/`: `build.mjs` (dist/ for deployment), `build-ui.mjs` (the bundle, and the dictionaries), `pwa.mjs` (the installable app);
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
npm run lint
```

`npm run lint` checks the code's style and common mistakes with [Biome](https://biomejs.dev) (`biome.json`); `npm run format` fixes what it can.

They check the game's colours (doubled letters), the certain tiles and the « yellow or green » ones of a word being added (also against real answers, which they must never drop), the colours cleared, the tiles not entered yet and « The rest is grey », when the word is found, the help when no word fits, the player's own words, the tiles deduced from a green or yellow one (also against real answers from the dictionaries, which must stay possible while the colours are entered one by one), the filter (and that it never makes a word found nor changes the help), the letters typed (accents folded, Ñ kept in Spanish), the entropy, the order of the next words and the length of their bars, the catalogs of every language, each language of words (its keyboard, its examples), the saved games (switching, undo, damaged data, the format of earlier versions), the keyboard (automatic, or picked for one language of words), and the installable app.

## Deploy

```bash
npm run deploy
```

Builds `dist/` (the page with hashed file names, the manifests, the service worker) and deploys it to the Cloudflare Pages project « pigment ». No database and no secret: `wrangler.toml` is all it needs.

## Dictionaries

The words come from [descaps-words](https://github.com/jocgir/descaps-words), the lists Pigment shares with [Ensemble](https://github.com/jocgir/ensemble), the word game of descaps.ca: one source, so that a word Ensemble takes is a word Pigment knows. `package.json` pins a tagged version; the build copies its lists into `public/dict/`, and its `meta.json` (letters, flags, counts) is in app.js. What is Pigment's own is in `shared/langs.ts`: each language's keyboard (the automatic choice; the settings can pick another one for that language), and the examples of the kinds of words that can be left out.

To change the words, change them in descaps-words, tag a version, then move Pigment to it (`npm install github:jocgir/descaps-words#vX.Y.Z`); the tests say whether the examples still hold.

## Adding a language

- **For the page**: add its catalog to `locales/ui/` (the tests say what is missing) once descaps-common knows the language.
- **For the words**: add it to descaps-words, then say in `shared/langs.ts` how Pigment plays it. The tests say what is missing.

## Automatic deploy

Every merge to `main` is deployed by GitHub Actions (the `deploy` job of `.github/workflows/tests.yml`) once the tests pass. `npm run deploy` still works by hand. The repository needs these Actions secrets: `CLOUDFLARE_API_TOKEN` (permissions: Cloudflare Pages Edit) and `CLOUDFLARE_ACCOUNT_ID`.
