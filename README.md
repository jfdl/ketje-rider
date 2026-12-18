# Ketje Rider

Pilote un hélico dans les **19 communes de Bruxelles**, en 3D, directement dans le navigateur.
Rues et bâtiments réels sur base des coordonnées d'Open street map, Atomium, Grand-Place, Cinquantenaire, Basilique de Koekelberg, Palais de Justice… a skinner

**▶ Jouer : https://jfdl.github.io/ketje-rider/**

Fork de [oldl/ketje-rider](https://github.com/oldl/ketje-rider). Les ajouts faits ici (nids de poule, avions, fritkots, voiture qui se déglingue…) ont été proposés au projet d'origine et y ont été intégrés.

![L'hélicoptère devant l'Atomium](docs/helico-atomium.png)

![En voiture dans les rues de Bruxelles](docs/apercu.png)

![Pralinette, le poney ailé, au-dessus des toits](docs/poney-vol.png)

## Commandes

| Touche | Action |
|---|---|
| ↑ ↓ ← → ou Z Q S D (W A S D) | conduire |
| Espace | frein (en hélico : monter ; à dos de poney : battre des ailes) |
| Maj ou X | descendre (hélico, poney) |
| H | voiture ⇄ hélicoptère |
| P | voiture ⇄ poney ailé |
| C | changer de caméra |
| R | retour au départ |
| L | mission « Les frites refroidissent » |
| G | garage : livrée, motif, néons, aileron, sono |
| N | allumer la radio / station suivante |
| M | morceau suivant |
| K | couper / remettre les bruitages (klaxons, accidents, voix off) |

Le **garage** (🎨) change la peinture de la voiture (bleu à éclair jaune, rose bonbon, flammes, Diables rouges…), ajoute des néons sous la caisse, un aileron et une sono dans le coffre ouvert qui bat au rythme des basses. L'**autoradio** (📻) a quatre stations de morceaux originaux générés en direct par le navigateur (Fritkot FM, Radio Manneken, Techno Tour & Taxis, Chicon Chill), des radios belges en direct (Studio Brussel, MNM, StuBru UNTZ, Radio 1) et « Ma playlist » pour écouter tes propres fichiers audio (ils restent sur ton appareil).

Des voitures circulent dans les rues : mets-toi en travers pour les bloquer (elles klaxonnent), mais ne les percute pas trop vite… *Ja ma Nee tich!*

## Chantiers réels

Les chantiers en cours viennent de Bruxelles Mobilité (« Chantiers et incidents », CC0). Une rue fermée dans les deux sens
est barrée pour de vrai dans le jeu : il faut faire le détour. La mission **« Les frites refroidissent »** (touche L) demande de
livrer un cornet de l'autre côté d'une fermeture avant la fin du chrono. Source, champs et mise à jour : [DONNEES-CHANTIERS.md](DONNEES-CHANTIERS.md).

La barre de recherche accepte une adresse (« Rue Royale 12 ») ou un monument. Sur mobile, des boutons tactiles apparaissent.

Le jeu est en rendu « voxel » : Bruxelles en petits blocs à l'heure dorée, avec briques, pavés, balcons, lampadaires et reflets dans le canal. Le menu « Ambiance » en bas de l'écran passe de jour à nuit (ou `?skin=nuit` dans l'adresse).

![Le canal en rendu voxel](docs/voxel-canal.png)

Mode photo : `?pos=x,z` place la voiture (en mètres depuis la Grand-Place, x vers l'est, z vers le sud) et `?photo=x,y,z,cx,cy,cz` fixe la caméra en (x,y,z), tournée vers (cx,cy,cz), sans l'interface.

Qualité d'image : menu « Image » en bas de l'écran (`auto`, `haute`, `normale`, `basse`), ou dans l'adresse avec `?qualite=basse`. En `auto`, le jeu démarre en haute qualité sur ordinateur et baisse tout seul la résolution si l'image rame.

## Créer un skin

Tout l'habillage du jeu (couleurs du ciel, des façades, des routes, de la voiture, textures des fenêtres, modèles 3D des monuments)
est rangé dans le dossier [`skins/`](skins/). Un skin, c'est un dossier avec un fichier `skin.json` qui ne contient **que ce que vous changez**.

```
skins/
  index.json          ambiances proposées dans le menu (Jour, Nuit)
  voxel/              le skin du jeu (Jour), complet : sert de base à tous les autres
    skin.json
    monuments.js      modèles 3D des monuments
  nuit/               Bruxelles de nuit, uniquement des couleurs et des lumières
    skin.json
```

Pour essayer un skin : `?skin=monskin` à la fin de l'adresse. Le menu du jeu ne propose que Jour et Nuit.

👉 Le guide complet est dans **[SKINS.md](SKINS.md)**.

![Ambiance nuit](docs/skin-nuit.png)

## Lancer le jeu chez soi

Le jeu est un site statique, sans compilation. Il faut juste un petit serveur web (les navigateurs bloquent `fetch` en `file://`) :

```bash
git clone https://github.com/jfdl/ketje-rider
cd ketje-rider
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

three.js (0.170) est chargé depuis jsDelivr via l'import map de `index.html`.

## Organisation du code

| Chemin | Rôle |
|---|---|
| `index.html` | page, interface (HUD, recherche, mini-carte), styles |
| `src/main.js` | moteur : chargement des tuiles, routes, bâtiments, physique voiture/hélico, caméra, recherche d'adresse |
| `src/chantiers.js` | chantiers réels (cônes, barrières, panneaux, collisions) et mission « Les frites refroidissent » |
| `src/poney.js` | Pralinette, le poney ailé : modèle, galop, petit vol |
| `src/tuning.js` | garage : livrées, motifs dessinés, jantes, aileron, néons, sono ; panneaux garage et autoradio |
| `src/radio.js` | autoradio : synthé Web Audio qui génère les morceaux, radios en direct, playlist de fichiers perso |
| `skins/` | habillage (voir [SKINS.md](SKINS.md)) |
| `decouvrir/` | page de présentation du jeu (statique, sans dépendance) : https://oldl.github.io/ketje-rider/decouvrir/ |
| `data/world.json` | toutes les rues, limites de la région et des communes, liste des tuiles |
| `data/t/{i}_{j}.json` | bâtiments par tuile de 1 km (chargées autour du joueur) |
| `data/g/{i}_{j}.json` | parcs, forêts, terrains, eau et arbres par tuile |
| `data/addresses.json` | adresses pour la recherche (chargé au premier clic dans la barre) |
| `data/chantiers.json` | chantiers rapprochés des rues du jeu, avec date de collecte et mission (`tools/fetch_chantiers.py`) |
| `data/monuments.json` | position et type des monuments, bâtiments masqués (`hide`) et zones de couleurs spéciales (`tint`) |
| `tools/` | scripts Python qui régénèrent `data/` à partir d'Overture Maps |

Coordonnées : mètres, origine sur la Grand-Place (50.8467 N, 4.3525 E), `x` vers l'est, `z` vers le sud.

## Régénérer les données

Les données viennent d'OpenStreetMap https://www.openstreetmap.org/#map=8/50.510/4.475  (release `2026-11-18.0`), lues directement sur leur bucket S3 public.

```bash
pip install pyarrow shapely
python3 tools/fetch19.py div        # limites région + communes
python3 tools/fetch19.py roads
python3 tools/fetch19.py bld
python3 tools/fetch19.py addr
python3 tools/fetch19.py landuse
python3 tools/fetch19.py land
python3 tools/fetch19.py water      # tout arrive dans sources/ (ignoré par git)
python3 tools/prep19.py             # -> data/world.json, data/t/, data/addresses.json
python3 tools/prep_green.py         # -> data/g/ (+ met à jour data/world.json)
python3 tools/fetch_hauteurs.py      # hauteurs des toits (urban.brussels, via WMS) -> sources/hauteurs/
python3 tools/prep_hauteurs.py       # -> remplace les hauteurs dans data/t/ (à relancer après prep19)
python3 tools/fetch_inventaire.py     # Inventaire du patrimoine (urban.brussels) -> sources/inventaire.json
python3 tools/prep_facades.py        # -> data/f/ (style de façade par bâtiment ; à relancer après prep19)
```

Pour une autre release d'Overture, changez `R=` dans `tools/fetch19.py`. Pour une autre ville, changez la bbox dans
`fetch19.py`, le code région (`BE-BRU`) et l'origine `LAT0, LON0` dans `prep19.py` / `prep_green.py`, et videz `data/monuments.json`.

## Contribuer

Les pull requests sont bienvenues : nouveaux skins, nouveaux monuments, corrections de hauteurs de bâtiments, meilleure physique, nouvelle interaction, whatever..
Gardez les skins dans leur dossier, et n'ajoutez pas de logos ou de marques déposées sans l'accord de leur propriétaire.

## Licences

- **Code** (`index.html`, `src/`, `skins/`, `tools/`) : [MIT](LICENSE).
- **Données** (`data/`) : rues, bâtiments, espaces verts © contributeurs [OpenStreetMap](https://www.openstreetmap.org/copyright) et Overture Maps Foundation, sous [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) ; adresses © Région de Bruxelles-Capitale, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) ; chantiers Bruxelles Mobilité, CC0. Détails dans [data/LICENSE.md](data/LICENSE.md).
- [three.js](https://threejs.org) : MIT.
