# Chantiers routiers : source et mise à jour

Les chantiers du jeu sont des chantiers réels, publiés par **Bruxelles Mobilité** (licence **CC0**).

## Source

Catalogue [data.mobility.brussels](https://data.mobility.brussels/fr/info/27a5c729-80c9-42fc-9454-a278a56a5ca2/), jeu
« **Chantiers et incidents** ». Il est servi de trois façons, avec les mêmes objets :

| Accès | Adresse | Remarque |
|---|---|---|
| WFS (utilisé) | `https://data.mobility.brussels/geoserver/bm_traffic/wfs`, couche `bm_traffic:events` | GeoJSON en EPSG:4326, sans clé |
| API | `https://api.mobility.brussels/datasets/v1/traffic/collections/traffic_events/items/` | API OGC, coordonnées en EPSG:3812 ; le catalogue annonce un *bearer token* pour un usage « en service » |
| Liste des conséquences | `…/collections/traffic_event_consequences/items/` | les 15 conséquences possibles et leur niveau d'impact |

Le jeu voisin « Chantiers (communication) » (`bm_traffic:worksites_comm`) n'est pas utilisé : 120 points avec seulement
un nom de rue, une phrase et un lien, sans dates ni impact, tous mis à jour le 26/11/2024.

## Champs que la source fournit réellement

Constaté le 17/12/2026 sur 196 objets, tous des travaux (`datex_codes` = `RWK`).

| Champ | Contenu | Usage dans le jeu |
|---|---|---|
| `fid` | identifiant de l'événement | identifiant du chantier |
| `geometry` | **un point** seulement (aucune ligne ni zone, `zone_fr` toujours vide) | rapproché du tronçon de rue le plus plausible |
| `location_fr` / `_nl` | nom de la rue | doit correspondre au nom de la rue du jeu |
| `orientation` | cap de la voirie en degrés depuis le nord (ou -1 intérieur, -2 extérieur, -3 inconnue, -4 invalide) | doit correspondre au cap du tronçon (± 35°) |
| `direction_fr` | sens concerné, en texte libre (« Nord-Est », « CENTRE », « E411 »…) | non utilisé (trop libre) |
| `start_time`, `end_time` | période de validité (fin prévue, ou fin réelle) | le jeu n'affiche que les chantiers en cours à l'heure du joueur |
| `is_active` | actif au moment de la mise à jour | informatif ; on se fie aux dates |
| `importance` | 0 hors chaussée, 1 bandes fermées ou rétrécies, 2 une direction fermée, 3 toutes directions bloquées | impact |
| `consequences_fr` | une ou plusieurs conséquences séparées par `\|` (« Les deux directions fermées », « Bandes rétrécies », « Trottoir obstrué »…) | impact + texte affiché |
| `impacted_lanes` | bandes touchées, `0\|1\|0` | non utilisé (on ne sait pas dans quel ordre lire les bandes) |
| `road_type_fr` | `Street` ou `Ring` | — |
| `last_update`, `last_layer_update` | mise à jour de l'objet / de la couche | — |

## Ce que le jeu en fait

- **Fermeture** (`Les deux directions fermées`, importance 3) : cônes des deux côtés, panneau « Route barrée » et
  **barrières qui arrêtent la voiture**, en travers de toutes les chaussées de la rue.
- **Restriction** (bandes fermées ou rétrécies, une direction fermée) : cônes qui neutralisent un côté et panneau
  « Travaux », sans collision.
- **Hors chaussée** (trottoir, stationnement) : cônes au bord de la route et panneau, sans collision.
- Les panneaux portent un feu orange clignotant qu'on voit de loin, et chaque chantier a un triangle sur la mini-carte.

Un chantier est **écarté** quand son point est :
- à moins de 14 m d'un carrefour ;
- près de deux chaussées du même nom qui ne se touchent pas (voies parallèles, contre-allées), sauf pour une fermeture
  des deux directions où la barrière couvre toutes les chaussées ;
- sur une autoroute ou une voie rapide (tunnels et niveaux séparés : le jeu n'a pas de tunnels) ;
- à plus de 25 m d'une rue du même nom et de même orientation ;
- ou si la barrière couperait une autre rue.

## Mise à jour

Le WFS répond avec `Access-Control-Allow-Origin: *`, mais le rapprochement au réseau du jeu et le calcul des détours
se font une fois, hors du navigateur :

```bash
python3 tools/fetch_chantiers.py        # télécharge la source, écrit data/chantiers.json (~25 Ko)
python3 tools/fetch_chantiers.py -v     # idem, avec le détail des missions possibles
python3 tools/fetch_chantiers.py --hors-ligne   # relit sources/chantiers_brut.json sans réseau
```

`data/chantiers.json` contient la date de collecte (`collecte`), les chantiers placés et la mission. Il suffit de relancer
le script et de committer le fichier. Si le fichier manque ou si aucun chantier n'est en cours, le jeu tourne sans chantiers.

## Mission « Les frites refroidissent »

Bouton « 🍟 Livraison » ou touche **M**. Le script choisit une fermeture réelle en cours (de préférence encore valable
une semaine), place le départ ~180 m avant et l'arrivée ~180 m après, en suivant la rue. Le chemin le plus court passe
par la fermeture ; il faut un détour plus long d'au moins 100 m et d'au plus 4 fois le trajet direct. Le détour est
calculé sans les ruelles ni les voies de service (trop étroites dans le jeu), mais le joueur peut les prendre. Le chrono
vaut ce détour parcouru à ~27 km/h, plus 25 s, arrondi à 5 s.

Si cette fermeture n'est plus en cours à l'heure du joueur, ou si aucune ne convient, le jeu utilise un
**chantier de démonstration** fictif (panneau « DÉMO · FICTIF », bandeau « Chantier de démonstration »), posé sur une
rue étroite proche du centre (façades proches, détour d'environ 700 m) et visible seulement pendant la mission.
