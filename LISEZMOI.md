# Pigment : le solveur Wordle

*English: [README.md](README.md)*

Recopiez votre partie de Wordle case par case : Pigment liste les mots encore possibles, du plus probable au moins probable, et propose le meilleur prochain mot par entropie. Des mots en **français, anglais, espagnol, portugais, allemand et italien**, de 4 à 11 lettres ; la page elle-même est dans les douze langues des apps de descaps.ca.

- **Pas de champs à remplir** : tapez un mot, puis cliquez la moitié gauche d'une case pour le vert, la moitié droite pour le jaune. Les lettres doublées sont traitées exactement comme dans le jeu. Quand on ajoute un mot suggéré, les couleurs déjà certaines sont remplies.
- **Classés par usage réel** : la solution probable vient en tête, avec sa chance estimée.
- **Le prochain mot par entropie** : celui qui, en moyenne, élimine le plus de candidats (calculé dans un worker, hors du fil de la page).
- **Des sortes de mots à exclure** pour les jeux qui n'en prennent pas comme solution : pluriels, verbes conjugués, féminins (français) et noms propres, autant que le dictionnaire de chaque langue les connaît.
- **Sans compte, rien n'est envoyé** : la partie reste dans le navigateur (localStorage). Pigment utilise le code commun des apps de descaps.ca ([descaps-common](https://github.com/jocgir/descaps-common) : langues, menu des langues, app installable), mais n'est pas l'une des apps avec connexion : ni compte, ni base de données, ni place dans leur sélecteur d'apps.
- **Installable** sur un téléphone ou un ordinateur, et utilisable hors ligne une fois ouverte.

Pigment est un logiciel libre ([AGPL-3.0](LICENSE)). Les listes de mots ont leurs propres licences : voir [Dictionnaires](#dictionnaires).

## Organisation

- `src/ui/` : la page, en TypeScript, regroupée par esbuild dans `public/app.js` :
  `main.ts` (point d'entrée, tous les écouteurs), `page.ts` (le cadre, redessiné quand la langue change), `board.ts` (la grille et le clavier), `results.ts` (le compte, les suggestions, la liste, la carte des lettres), `state.ts` (la partie, gardée dans ce navigateur, et l'annulation), `dictionaries.ts` (le chargement des mots), `lang.ts` (la langue de la page), `worker.ts` (le worker qui note les essais), `dom.ts` ;
- `shared/` : ce que la page et les tests partagent : `feedback.ts` (les couleurs d'un essai, les cases certaines), `words.ts` (dictionnaires, indicateurs, claviers, candidats, filtre de la liste), `entropy.ts` (la note des essais) ;
- `locales/ui/<langue>.json` : chaque phrase de la page, en ICU MessageFormat ; le français est la source ;
- `public/` : `index.html`, `style.css`, les icônes, et `dict/` (les dictionnaires et `meta.json`) ;
- `scripts/` : `build.mjs` (dist/ pour le déploiement), `build-ui.mjs` (le paquet de la page), `pwa.mjs` (l'app installable), `dict/` (la construction des dictionnaires) ;
- `test/` : les tests.

Le code, les commentaires et les noms sont en anglais ; seul LISEZMOI.md est en français.

## Essayer en local

```bash
npm install
npm run dev        # http://localhost:8794
```

`npm run dev` regroupe la page et sert `public/` avec Wrangler. Après un changement dans `src/ui/`, relancez `npm run build:ui` (ou `node scripts/build-ui.mjs --watch`).

## Tests

```bash
npm run typecheck
npm test
```

Ils vérifient les couleurs du jeu (lettres doublées), les cases certaines, le filtre de la liste, les lettres tapées (accents ignorés, Ñ gardé en espagnol), l'entropie, les catalogues de chaque langue, chaque dictionnaire par rapport à `meta.json`, et l'app installable.

## Déployer

```bash
npm run deploy
```

Construit `dist/` (la page avec ses fichiers nommés par leur contenu, les manifestes, le service worker) et le déploie sur le projet Cloudflare Pages « pigment ». Ni base de données ni secret : `wrangler.toml` suffit.

## Dictionnaires

Chaque langue et chaque longueur a deux fichiers dans `public/dict/` : `<langue>-<L>.txt`, tous les mots à la suite, du plus courant au plus rare, et `<langue>-<L>.f.txt`, un caractère par mot dont le code moins 48 donne ses indicateurs : 1 féminin, 2 pluriel, 4 verbe conjugué, 8 nom propre. `meta.json` dit ce que chaque langue a : ses lettres, son clavier, les indicateurs qu'elle connaît, des exemples, ses sources, la partie montrée au départ et, par longueur, le nombre de mots et le nombre de mots courants.

- **Français** : Lexique 3.83 (CC BY-SA 4.0) et la liste du Projet Gutenberg ; **anglais** : ENABLE (domaine public) et les fréquences d'OpenSubtitles. Leurs noms propres viennent des dictionnaires de LibreOffice (`scripts/dict/proper-nouns.mjs`).
- **Espagnol, portugais, allemand, italien** : les fréquences OpenSubtitles 2018 de [FrequencyWords](https://github.com/hermitdave/FrequencyWords) (CC BY-SA 4.0), vérifiées avec les [dictionnaires Hunspell de LibreOffice](https://github.com/LibreOffice/dictionaries). `scripts/dict/build.mjs` explique comment les mots et les indicateurs sont choisis ; pour les reconstruire :

```bash
brew install hunspell
# sources/ (ignoré par git) : les listes de fréquences et les dictionnaires Hunspell, comme le dit l'entête de build.mjs
node scripts/dict/build.mjs es pt it de   # l'allemand en dernier : il emprunte les noms propres des autres
```

Les indicateurs valent ce que valent leurs sources : le portugais et l'italien n'ont pas l'option « verbes conjugués », leurs dictionnaires Hunspell ne distinguant pas un nom d'une forme de verbe ; les noms propres allemands sont ceux que les autres langues connaissent.

### Partagés avec Ensemble

[Ensemble](https://github.com/jocgir/ensemble), le jeu de mots de descaps.ca, prend ses mots dans ces dictionnaires : ses essais acceptés sont les listes de Pigment, et ses solutions les mots courants sans indicateur. Pigment en est la source : on change un dictionnaire ici, puis Ensemble reconstruit ses listes à partir de lui, si bien qu'un mot qu'Ensemble accepte est un mot que Pigment connaît.

## Ajouter une langue

- **Pour la page** : ajoutez son catalogue dans `locales/ui/` (les tests disent ce qui manque), une fois que descaps-common connaît la langue.
- **Pour les mots** : construisez ses deux fichiers par longueur (une liste de fréquences et un dictionnaire Hunspell suffisent : ajoutez-la à `LANGS` dans `scripts/dict/build.mjs`), puis décrivez-la dans `meta.json`. Les tests vérifient les fichiers par rapport à elle.
