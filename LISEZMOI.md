# Pigment : le solveur Wordle

*English: [README.md](README.md)*

Recopiez votre partie de Wordle case par case : Pigment liste les mots encore possibles, du plus probable au moins probable, et propose le meilleur prochain mot par entropie. Des mots en **français, anglais, espagnol, portugais, allemand et italien**, de 4 à 11 lettres ; la page elle-même est dans les douze langues des apps de descaps.ca.

- **Pas de champs à remplir** : tapez un mot, puis cliquez la moitié gauche d'une case pour le vert, la moitié droite pour le jaune. Les lettres doublées sont traitées exactement comme dans le jeu. Quand on ajoute un mot, les couleurs déjà certaines sont remplies, et une case qu'aucun mot possible ne colore en gris est marquée « jaune ou vert ».
- **Plusieurs grilles à la fois** (Dordle, Quordle…) : « Effacer les couleurs » garde les essais et retire leurs couleurs, pour saisir celles de la grille suivante sur les mêmes mots. Les cases sont alors creuses, pas encore saisies : elles n'éliminent rien, si bien que la liste est juste dès la première couleur. Quand le reste d'un essai est gris, un clic sur son ✓ (« Le reste est gris ») le dit. Un mot ajouté normalement ne change pas : ses cases sans couleur comptent comme grises.
- **Une case verte remplit les autres essais** : la même lettre à la même place devient verte, et un essai qui ne l'a qu'ailleurs la reçoit en jaune. Seules les cases à vérifier (un petit point) ou pas encore saisies sont remplies, et retirer le vert reprend ce qui en venait.
- **Une case jaune aussi**, dans les essais qui n'ont la lettre qu'une fois : jaune à la même place, « jaune ou vert » ailleurs (une pastille moitié verte, moitié jaune). Les mots possibles acceptent les deux couleurs pour une telle case, jusqu'à ce qu'elle ait la sienne.
- **Dès qu'un essai est tout vert, le mot est trouvé** : on ne peut plus ajouter de mot, et « Effacer les couleurs » (la grille suivante) ou « Tout effacer » (une nouvelle partie) sont proposés. Corriger une case rouvre la grille, avec le mot qui était en cours de frappe. Quand seul le dictionnaire rend l'essai tout vert, Pigment demande d'abord si le jeu le montre aussi, car la solution peut manquer au dictionnaire : « Non » remet ces cases à vérifier, et en changer une aussi.
- **Quand aucun mot ne convient**, Pigment le dit et aide : les mots des sortes exclues qui conviendraient, les cases dont la couleur suffit à écarter tous les mots, et ce qu'on sait du mot sans le dictionnaire. Un mot trouvé qui manque au dictionnaire peut être retenu : il compte dès lors, dans ce navigateur seulement, et peut être retiré. Un lien ouvre une issue sur descaps-words avec le mot déjà rempli ; rien n'est envoyé tant que vous ne l'envoyez pas là-bas.
- **Classés par usage réel** : la solution probable vient en tête, avec sa chance estimée.
- **Les meilleurs prochains mots**, classés selon ce que chacun élimine de la liste en moyenne (son entropie, en bits : un bit coupe en deux le nombre de mots possibles) et sa chance d'être la solution (calculé dans un worker, hors du fil de la page). Chacun affiche combien de mots il laisse et cette chance ; sa barre suit l'ordre.
- **Des sortes de mots à exclure** pour les jeux qui n'en prennent pas comme solution : pluriels, verbes conjugués, féminins (français) et noms propres, autant que le dictionnaire de chaque langue les connaît.
- **Un filtre de lettres**, sous le nombre de mots possibles : les lettres que le mot contient (« Avec », dans n'importe quel ordre ; `EE` pour au moins deux E), celles qu'il ne contient pas (« Sans ») et les lettres à des places données (« Motif », comme `?A??E` ; les places qui manquent à la fin sont libres). Il s'applique au compte, aux meilleurs prochains mots, à la liste et à la carte des lettres. C'est une hypothèse : il ne colore aucune case, ne fait jamais trouver le mot et, quand lui seul ne laisse aucun mot, Pigment le dit et propose de l'effacer.
- **Une partie par langue et par longueur** : en changeant l'une ou l'autre, on retrouve sa partie comme on l'a laissée, y compris le mot en cours de frappe et le filtre. « Effacer les couleurs » et « Tout effacer » retirent le filtre ; les annuler le ramène.
- **Sans compte, rien n'est envoyé** : les parties restent dans le navigateur (localStorage). Pigment utilise le code commun des apps de descaps.ca ([descaps-common](https://github.com/jocgir/descaps-common) : langues, menu des langues, app installable, sélecteur d'apps sur son logo), mais n'est pas l'une des apps avec connexion : ni compte, ni base de données. Son logo ouvre le menu des autres apps ; aucune d'elles ne liste Pigment.
- **Installable** sur un téléphone ou un ordinateur, et utilisable hors ligne une fois ouverte.

Pigment est un logiciel libre ([AGPL-3.0](LICENSE)). Les listes de mots viennent de [descaps-words](https://github.com/jocgir/descaps-words), avec leurs propres licences.

## Organisation

- `src/ui/` : la page, en TypeScript, regroupée par esbuild dans `public/app.js` :
  `main.ts` (point d'entrée, tous les écouteurs), `page.ts` (le cadre et les réglages, redessinés quand la langue change), `board.ts` (la grille et le clavier), `results.ts` (le compte, ce que garde le filtre, les suggestions ou le mot trouvé, la liste, la carte des lettres), `state.ts` (les parties, une par langue et par longueur, gardées dans ce navigateur, le clavier choisi pour chaque langue de mots, les mots du joueur, et l'annulation), `dictionaries.ts` (le chargement des mots), `lang.ts` (la langue de la page), `worker.ts` (le worker qui note les essais), `dom.ts` ;
- `shared/` : ce que la page et les tests partagent : `feedback.ts` (les couleurs d'un essai, ce qui est certain d'un mot qu'on ajoute), `words.ts` (dictionnaires, indicateurs, claviers, candidats, ce qu'une case verte ou jaune dit des autres essais, si le mot est trouvé, les mots du joueur), `filter.ts` (le filtre du joueur sur les mots possibles), `help.ts` (que dire quand aucun mot ne convient), `langs.ts` (comment se joue chaque langue de mots : son clavier, ses exemples), `entropy.ts` (la note des essais, leur classement) ;
- `locales/ui/<langue>.json` : chaque phrase de la page, en ICU MessageFormat ; le français est la source ;
- `public/` : `index.html`, `style.css`, les icônes ; `dict/` y est copié depuis descaps-words par le build ;
- `scripts/` : `build.mjs` (dist/ pour le déploiement), `build-ui.mjs` (le paquet de la page, et les dictionnaires), `pwa.mjs` (l'app installable) ;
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
npm run lint
```

`npm run lint` vérifie le style du code et les erreurs courantes avec [Biome](https://biomejs.dev) (`biome.json`) ; `npm run format` corrige ce qui peut l'être.

Ils vérifient les couleurs du jeu (lettres doublées), les cases certaines et les « jaune ou vert » d'un mot qu'on ajoute (aussi face à de vraies solutions, qu'elles ne doivent jamais écarter), les couleurs effacées, les cases pas encore saisies et « Le reste est gris », le mot trouvé, l'aide quand aucun mot ne convient, les mots du joueur, les cases déduites d'une verte ou d'une jaune (aussi face à de vraies solutions des dictionnaires, qui doivent rester possibles pendant qu'on saisit les couleurs une à une), le filtre (et qu'il ne fait jamais trouver un mot ni ne change l'aide), les lettres tapées (accents ignorés, Ñ gardé en espagnol), l'entropie, l'ordre des prochains mots et la longueur de leurs barres, les catalogues de chaque langue, chaque langue de mots (son clavier, ses exemples), les parties gardées (passage de l'une à l'autre, annulation, données abîmées, format des versions précédentes), le clavier (automatique, ou choisi pour une langue de mots), et l'app installable.

## Déployer

```bash
npm run deploy
```

Construit `dist/` (la page avec ses fichiers nommés par leur contenu, les manifestes, le service worker) et le déploie sur le projet Cloudflare Pages « pigment ». Ni base de données ni secret : `wrangler.toml` suffit.

## Dictionnaires

Les mots viennent de [descaps-words](https://github.com/jocgir/descaps-words), les listes que Pigment partage avec [Ensemble](https://github.com/jocgir/ensemble), le jeu de mots de descaps.ca : une seule source, si bien qu'un mot qu'Ensemble accepte est un mot que Pigment connaît. `package.json` épingle une version taguée ; le build copie ses listes dans `public/dict/`, et son `meta.json` (lettres, indicateurs, nombres de mots) est dans app.js. Ce qui est propre à Pigment est dans `shared/langs.ts` : le clavier de chaque langue (le choix automatique ; les réglages permettent d'en choisir un autre pour cette langue), et les exemples des sortes de mots qu'on peut exclure.

Pour changer les mots, changez-les dans descaps-words, taguez une version, puis faites-y passer Pigment (`npm install github:jocgir/descaps-words#vX.Y.Z`) ; les tests disent si les exemples tiennent toujours.

## Ajouter une langue

- **Pour la page** : ajoutez son catalogue dans `locales/ui/` (les tests disent ce qui manque), une fois que descaps-common connaît la langue.
- **Pour les mots** : ajoutez-la à descaps-words, puis dites dans `shared/langs.ts` comment Pigment la joue. Les tests disent ce qui manque.

## Déploiement automatique

Chaque fusion dans `main` est déployée par GitHub Actions (la tâche `deploy` de `.github/workflows/tests.yml`) une fois les tests réussis. `npm run deploy` fonctionne toujours à la main. Le dépôt a besoin de ces secrets Actions : `CLOUDFLARE_API_TOKEN` (permissions : Cloudflare Pages Edit) et `CLOUDFLARE_ACCOUNT_ID`.
