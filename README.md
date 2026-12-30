© 2026 [$FRANC by FRANCIS LE COQ]. Tous droits réservés.

Ce jeu et son code source sont une création originale dans le cadre du projet $FRANC.
Le code est fourni à titre de consultation. Toute reproduction, redistribution,
modification ou réutilisation, totale ou partielle, sans autorisation écrite
préalable de l'auteur est interdite.

$FRANC / Le Coq Francis et leurs visuels sont des marques du projet.


© 2026 [$FRANC by FRANCIS LE COQ]. All rights reserved.

This game and its source code are proprietary works created for the $FRANC project.
The source code is made available for inspection purposes only. No part of this game, its source code, assets, or related materials may be copied, reproduced, distributed, modified, published, or otherwise reused without the prior written consent of the copyright holder.

$FRANC, Francis Le Coq, and all related names, logos, characters, and visual identities are trademarks and intellectual property of the project.


## Organisation

| Dossier | Contenu |
| --- | --- |
| `Motus/`, `ChickenHang/`, `Motsmeles/` | Une page par jeu : son décor, ses règles, ses textes FR/EN |
| `Commun/jeu.js`, `jeu.css` | Coque partagée : menus, wallet, cagnotte, compétition, sauvegarde, bilans |
| `Commun/francis.js` | Francis animé (humeurs, gestes, larmes, confettis) |
| `Commun/mots.js` | Tirage des mots sans répétition, thèmes, vérification des essais de Motus |
| `Dictionnaires/` | Thèmes et exclusions à éditer à la main ; `dict_*.js`, `valides_*.js` et `mots_*.txt` sont générés |

Pour ajouter un thème, un mot, ou en interdire un : modifier `themes_*.txt` ou `exclus_*.txt`, puis lancer
`pip install msgpack && python3 Dictionnaires/tools/construire_dictionnaires.py`.
Après toute modification d'un fichier partagé, augmenter le `?v=` dans les trois pages pour contourner le cache de Telegram.

## Sources tierces / Third-party data

- Fréquences et natures des mots français : [Lexique 383](http://www.lexique.org) (CC BY-SA 4.0)
- Fréquences FR/EN : [wordfreq](https://github.com/rspeer/wordfreq) (données CC BY-SA 4.0)
- Natures des mots anglais : [WordNet 3.1](https://wordnet.princeton.edu), Princeton University
- Formes acceptées : dictionnaires Hunspell FR/EN, an-array-of-french-words, an-array-of-english-words
- Polices : Lilita One et Outfit (SIL Open Font License 1.1)
