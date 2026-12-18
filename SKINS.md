# Guide des skins

Un skin change l'apparence de Ketje Rider sans toucher au moteur. Il vit dans `skins/<nom>/`.

## 1. Créer son skin en 3 minutes

1. Copiez `skins/nuit/` en `skins/monskin/` (le nom du dossier : lettres, chiffres, `-` ou `_`).
2. Ouvrez `skins/monskin/skin.json` et changez les couleurs.
3. Ajoutez `"monskin"` à la liste de `skins/index.json` pour qu'il apparaisse dans le menu.
4. Lancez le jeu en local (`python3 -m http.server`) et ouvrez `http://localhost:8000/?skin=monskin`.

Le skin choisi est **fusionné par-dessus `classique`** : tout ce que vous ne mettez pas dans votre `skin.json`
garde la valeur du skin Classique. Un skin peut donc ne faire que 3 lignes :

```json
{
  "nom": "Voiture verte",
  "voiture": { "carrosserie": "#1f8a3a" }
}
```

Les tableaux (par exemple la liste des couleurs de murs) remplacent entièrement ceux de Classique, ils ne s'ajoutent pas.

## 2. Tout ce qu'on peut régler dans `skin.json`

Les couleurs s'écrivent en hexadécimal (`"#d91f1a"`). Référence complète : [`skins/classique/skin.json`](skins/classique/skin.json).

| Clé | Ce que ça change |
|---|---|
| `nom`, `auteur`, `description` | infos sur le skin |
| `ciel` | couleur du ciel en haut (zénith) |
| `lumiere.horizon` | couleur du ciel à l'horizon, aussi celle du brouillard (par défaut = `ciel`) |
| `brouillard` | `[début, fin]` du brouillard en mètres |
| `sol` | sol par défaut (entre les bâtiments) |
| `lumiere.ciel`, `lumiere.sol`, `lumiere.intensite` | lumière ambiante (venant du ciel / renvoyée par le sol) |
| `lumiere.soleil`, `lumiere.soleilIntensite` | couleur et force du soleil (qui fait les ombres) |
| `lumiere.soleilHauteur`, `lumiere.soleilAzimut` | position du soleil en degrés : hauteur au-dessus de l'horizon, et direction (0 = nord, 90 = est, 180 = sud, 270 = ouest). Un soleil bas fait de longues ombres |
| `lumiere.haloSoleil` | éclat du soleil (ou de la lune) dans le ciel, 0 = invisible |
| `lumiere.environnement` | force de la lumière renvoyée par tout le ciel ; elle se reflète aussi dans les vitres, l'eau et la carrosserie |
| `lumiere.ombrePied`, `lumiere.ombrePiedForce` | ombre douce au pied des murs : hauteur en mètres et force (0 à 1) |
| `lumiere.fenetresAllumees` | part des fenêtres allumées, de 0 à 1 (pour un skin de nuit) ; avec `fenetresCouleur` et `fenetresIntensite` |
| `lumiere.phares` | force des phares de la voiture qui éclairent la route (0 = éteints, ~400 la nuit) |
| `lumiere.halo`, `lumiere.haloSeuil` | halo lumineux autour des choses très claires (fenêtres, phares) ; 0 = pas de halo. Plus le seuil est bas, plus il y a de halo |
| `lumiere.exposition` | luminosité générale de l'image |
| `routes.trottoir`, `routes.pieton`, `routes.chaussee`, `routes.marquage` | trottoirs, rues piétonnes, asphalte, lignes blanches |
| `routes.nidDePoule`, `routes.nidDePouleRebouche` | nids de poule, et couleur d'un nid déjà pris (comme rebouché) |
| `batiments.murs` | liste de couleurs de façades, tirées au hasard pour chaque bâtiment |
| `batiments.toits` | liste de couleurs de toits plats |
| `facades.styles.<style>` | couleurs de façade (une variante tirée au hasard) pour les bâtiments repris à l'Inventaire du patrimoine d'urban.brussels. Styles : `neoclassique`, `eclectique`, `artnouveau`, `artdeco`, `moderniste`, `beauxarts`, `neoflamand`, `beton`, `pittoresque` |
| `facades.pierre`, `cadre`, `vitre`, `reflet`, `fer`, `accent`, `bois` | détails dessinés sur ces façades : pierre blanche, châssis, vitres, ferronneries, sgraffites Art nouveau, colombages |
| `facades.teinte` | assombrit ou colore toutes ces façades (ex. la nuit) ; `facades.actif: false` les désactive |
| `batiments.toitsTuiles` | couleur des toits des petites maisons (moins de 9 m) |
| `fenetres.image` | image PNG/JPG d'une travée de façade, dans le dossier du skin (voir plus bas). `null` = fenêtre dessinée avec les couleurs suivantes |
| `fenetres.mur`, `socle`, `cadre`, `vitre`, `reflet` | couleurs de la fenêtre dessinée |
| `palettes` | palettes de façades pour des zones précises (`gp` = Grand-Place, `royal` = Palais Royal), voir `tint` dans `data/monuments.json` |
| `nature.pelouse`, `foret`, `terrain`, `eau`, `eauReflet`, `tronc` | parcs, bois, terrains de sport, canal et étangs, troncs d'arbres |
| `nature.feuillage` | couleur des arbres en TSL : `[base, variation]` pour `teinte`, `saturation`, `luminosite` (0 à 1) |
| `voiture.carrosserie`, `sombre`, `vitres`, `phares`, `feuxArriere` | la voiture |
| `garage.livrees` | livrées proposées dans le garage : `nom`, `carrosserie`, `motif` (`eclair`, `bandes`, `flammes`, `tricolore`, `damier` ou vide), `couleurMotif`, `neon` (couleur ou vide), `jantes`, `aileron` et `sono` (vrai par défaut) |
| `helicoptere.carrosserie`, `sombre`, `vitres`, `derive` | l'hélicoptère |
| `poney.nom` | nom du poney ailé, affiché sur son bouton |
| `poney.robe`, `criniere`, `criniereClair`, `oreilles`, `sabots`, `ailes`, `yeux` | couleurs du poney (robe, deux tons de crinière et de queue, intérieur des oreilles, sabots et naseaux, ailes, iris) |
| `poney.marque`, `marqueTrait`, `etincelle` | la marque sur sa croupe : une gaufre de Bruxelles (couleur, quadrillage) et deux étincelles |
| `poney.vitesseGalop`, `vitesseVol` | vitesse au galop et en vol, en m/s |
| `poney.montee`, `plane`, `plafond` | vitesse de montée en battant des ailes, descente en planant (m/s), altitude maximale (m) |
| `interface.accent`, `encre`, `fondChargement` | couleur d'accent (boutons, repère), texte, écran de chargement |
| `minicarte.fond`, `bordure`, `route`, `pieton`, `texte`, `nid`, `avion` | la mini-carte (`texte` : nom de la commune et repère N ; `nid` : nids de poule pas encore pris ; `avion` : avions en approche) |
| `coffre.points`, `message` | score à partir duquel le coffre de la voiture ne ferme plus, et message affiché à ce moment. Mettre `"coffre": null` pour garder un coffre qui tient |
| `parechoc.points`, `message` | score à partir duquel le pare-chocs arrière se décroche, et message affiché à ce moment. Mettre `"parechoc": null` pour le garder en place |
| `phare.points`, `message` | score à partir duquel un feu arrière se décroche et pend par ses fils, et message affiché à ce moment. Mettre `"phare": null` pour le garder en place |
| `avions.carrosserie`, `bande` | couleurs des avions de ligne qui traversent le ciel quand on vole en hélicoptère. Mettre `"avions": null` pour ne pas en avoir |
| `avions.pointsEvite`, `pointsFrole`, `penalite`, `penaliteCrash` | points de l'hélico (compteur séparé de la voiture) : avion évité (passé à moins de 130 m), frôlé (moins de 45 m), points perdus à chaque avion touché et au crash |
| `avions.messages.evite`, `frole` | phrases tirées au hasard quand un avion est évité ou frôlé |
| `avions.degats` | 5 messages, un par avion touché : l'hélico se casse petit à petit (fumée, patin, rotor de queue, moteur en feu, panne totale) |
| `avions.crash`, `reparation` | messages au crash et quand l'hélico est réparé, 4 secondes après |
| `fritkot.etiquette`, `murs`, `enseigne`, `texte`, `auvent`, `cornet` | les baraques à frites (positions réelles, `data/fritkots.json`) : nom affiché sur l'enseigne et la mini-carte, couleurs. Mettre `"fritkot": null` pour les retirer |
| `fritkot.reparations.coffre`, `parechoc`, `phare`, `rien`, `dejaVenu` | messages quand on s'arrête devant un fritkot : pièce réparée, rien à réparer, fritkot déjà utilisé |
| `circulation.actif`, `nombre`, `couleurs` | les voitures qui roulent autour de toi : combien (40 par défaut, 150 max) et leurs couleurs. `"actif": false` pour une ville sans circulation |
| `circulation.vitesseAccident` | vitesse de choc (km/h) au-delà de laquelle un contact devient un accident |
| `circulation.voix.texte`, `dire`, `langue`, `debit`, `hauteur` | la voix off de l'accident : texte affiché, texte prononcé par la synthèse vocale du navigateur, langue de la voix (`nl-BE`, `fr-BE`…), vitesse et hauteur |
| `circulation.voix.audio` | un fichier son (mp3, ogg…) dans le dossier du skin, joué à la place de la synthèse vocale : pour enregistrer sa propre voix |
| `circulation.klaxons`, `bloquees`, `accident` | ce que disent les voitures bloquées, le bandeau « {n} voitures bloquées par toi » (singulier, pluriel) et le mot sous la voix off |
| `chantiers.cone`, `barriere`, `panneau`, `feu`, `minicarte` | couleurs des chantiers réels : cônes, rayures des barrières, bord des panneaux, feu clignotant, triangle sur la mini-carte |
| `chantiers.titre`, `demo` | nom de la mission de livraison et libellé du chantier de démonstration |
| `bestioles.fricadelle`, `chicon`, `moule` | les bestioles qui animent la ville : fricadelles volantes (`viande`, `grille`, `ailes`, `sauce`), chicons volants à hélice (`blanc`, `pointe`, `feuilles`), moules qui marchent sur les trottoirs (`coquille`, `nacre`, `chair`, `pattes`). `nombre` = combien autour du joueur ; `attrape` (fricadelle, chicon) et `ecrase` (moule) = messages affichés au hasard. Mettre `"bestioles": null` pour les retirer, ou `"nombre": 0` pour une seule espèce |
| `felicitations.paliers` | phrases affichées quand le score atteint un palier : liste de `{ "points": 100, "phrase": "…" }` |
| `felicitations.ensuite.tous`, `phrases` | au-delà du dernier palier, une phrase tirée au hasard tous les `tous` points. Mettre `"felicitations": null` pour ne rien afficher |
| `poelaert.couleur`, `titre`, `repliques` | la cabine téléphonique de la place Poelaert (clin d'œil à *Dikkenek*) : couleur, titre de la bulle et répliques affichées une à une. Mettre `"poelaert": null` pour la retirer |
| `voxel.actif` | rendu « voxel » : textures en gros pixels (briques, pierre, pavés, dalles, tuiles), toits à deux pans, bord des quais, arbres en cubes, et autour du joueur corniches, cordons, appuis de fenêtre, linteaux, balcons, lampadaires, passants et péniches. Voir le skin [`voxel`](skins/voxel/skin.json) |
| `voxel.pixels` | nombre de gros pixels sur la largeur d'une travée de façade (4 m). Moins = plus « pixel art » |
| `voxel.rayon`, `voxel.refaireApres` | rayon en mètres autour du joueur où les détails en relief sont construits, et distance à parcourir avant de les reconstruire |
| `voxel.balcons` | part des bâtiments qui ont des balcons (0 à 1) |
| `voxel.paves`, `joint`, `asphalte`, `quai`, `pierre`, `fer` | couleurs des pavés et de leurs joints, de l'asphalte des grands axes, du bord des quais, des corniches et des garde-corps |
| `voxel.lampadaire.mat`, `lumiere`, `intensite`, `voxel.lampadaireEcart` | lampadaires : couleur du mât, de la lanterne, force de la lumière, distance entre deux lampadaires d'un même côté |
| `voxel.passantsEcart`, `voxel.bateaux`, `voxel.bateauxMax` | distance moyenne entre deux passants, couleurs des coques et nombre maximum de péniches autour du joueur |
| `voxel.reflets`, `refletsResolution`, `vagues` | reflets des façades dans l'eau (0 = coupés), résolution de l'image reflétée (0.5 = moitié de l'écran), force des vaguelettes. Coupés en qualité `basse` |
| `voxel.toitsMaxHauteur`, `toitsMaxLargeur` | toits à deux pans seulement sur les bâtiments plus bas et plus étroits que ces valeurs (en mètres) |
| `monuments` | nom du fichier JS des modèles de monuments dans le dossier du skin (voir §4) |
| `monumentsEnPlus` | liste de monuments à ajouter à la carte (voir §5) |

## 3. Texture de façade

Mettez une image dans votre dossier, par exemple `skins/monskin/facade.png`, et :

```json
"fenetres": { "image": "facade.png" }
```

L'image est répétée sur les murs : **une répétition = 4 m de large et un étage (environ 3,3 m) de haut**.
Une image carrée de 128×128 ou 256×256 px avec une fenêtre au milieu marche très bien.
Elle est multipliée par la couleur du mur : dessinez-la en clair (blanc = couleur du mur telle quelle).

## 4. Modèles des monuments

Les monuments sont dessinés par du code three.js dans [`skins/classique/monuments.js`](skins/classique/monuments.js) :
une fonction par type (`atomium`, `tower`, `manneken`, `flag`, `arch`, `basilica`, `justice`).

Pour changer un ou plusieurs monuments dans votre skin :

```json
"monuments": "monuments.js"
```

et créez `skins/monskin/monuments.js` avec **seulement les types que vous redessinez** (les autres viennent de Classique) :

```js
export default {
  // Un Manneken-Pis géant en or
  manneken({THREE, g, L, put, box2}) {
    const or = new THREE.MeshStandardMaterial({ color: '#d4ad45', metalness: .9, roughness: .25 });
    put(g, new THREE.BoxGeometry(4, 6, 4), or, 0, 3, 0);
    put(g, new THREE.SphereGeometry(2, 20, 14), or, 0, 8, 0);
    box2(g, L.x, L.z, 0, 2, 2, 20); // collision
  },
};
```

Chaque fonction reçoit :

| | |
|---|---|
| `THREE` | three.js |
| `g` | un `THREE.Group` déjà placé et tourné : dessinez autour de (0, 0, 0), en mètres, `y` vers le haut |
| `L` | l'entrée du monument (`x`, `z`, `ry`, `name` + vos champs à vous) |
| `put(parent, geo, mat, x, y, z)` | ajoute un mesh avec ombres et le renvoie |
| `tube(parent, a, b, rayon, mat)` | cylindre entre deux `THREE.Vector3` |
| `box2(g, x, z, ry, demiLargeur, demiProfondeur, hauteur)` | boîte de collision, **en coordonnées monde** (`L.x + …`) |
| `stone(couleur)` | matériau mat rapide |
| `skin`, `renderer`, `scene`, `cache` | le skin fusionné, le renderer, la scène, un objet partagé |

Pour charger un modèle glTF, importez `GLTFLoader` depuis
`https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js` en haut de votre `monuments.js`
et ajoutez le modèle dans `g` une fois chargé. Vérifiez que vous avez le droit de redistribuer le modèle.

## 5. Ajouter un monument

Ajoutez dans votre `skin.json` :

```json
"monumentsEnPlus": [
  { "t": "fontaine", "name": "Ma fontaine", "x": 120, "z": -340, "ry": 0 }
]
```

et une fonction `fontaine(ctx){…}` dans votre `monuments.js`. Le monument apparaît aussi comme raccourci dans la recherche.

Pour trouver `x` et `z` : en mètres depuis la Grand-Place, `x` vers l'est et `z` vers le **sud**.
Depuis une latitude/longitude : `x = (lon - 4.3525) * 70 287`, `z = -(lat - 50.8467) * 110 574`.

Pour ajouter un monument **à tous les skins**, mettez-le plutôt dans `data/monuments.json` et sa fonction dans
`skins/classique/monuments.js`. `hide` y liste les bâtiments à cacher (`[x, z, rayon, collision 0/1]`) quand un monument
les remplace, et `tint` les zones de façades colorées (`[x, z, rayon, "nomDePalette"]`).

## 6. Partager son skin

Faites un fork, ajoutez votre dossier dans `skins/` et son nom dans `skins/index.json`, puis ouvrez une pull request.
Merci de n'utiliser que des images et des modèles que vous avez le droit de partager, sans logo ni marque déposée.
