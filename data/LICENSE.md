# Licence des données (dossier `data/`)

Le code du jeu est sous licence MIT (voir `../LICENSE`), **mais pas les données de ce dossier**.

| Fichiers | Source | Licence |
|---|---|---|
| `world.json` (rues, limites des communes), `t/*.json` (bâtiments), `g/*.json` (parcs, forêts, eau, arbres) | [Overture Maps Foundation](https://overturemaps.org), release 2026-11-18.0, données issues en grande partie d'[OpenStreetMap](https://www.openstreetmap.org/copyright) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| `addresses.json` | Adresses de la Région de Bruxelles-Capitale (BOSA / BeST), via Overture Maps | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `chantiers.json` | Bruxelles Mobilité, « Chantiers et incidents » (couche WFS `bm_traffic:events`), rapprochés des rues du jeu par `tools/fetch_chantiers.py` | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `f/*.json` (style de façade et année par bâtiment) | [Inventaire du patrimoine architectural](https://monument.heritage.brussels), urban.brussels, via le WFS BruGIS (`URBAN_DCH_IBH:Irismonument_inventory`) | données ouvertes, CC0 selon le catalogue BruGIS (on cite la source quand même) |
| hauteurs des bâtiments dans `t/*.json` | couche « Building height » d'urban.brussels (BruGIS, `URBAN_DCC_ER:Building_height`), calculée sur UrbIS 3D | données ouvertes BruGIS (on cite la source) |
| `monuments.json` | Positions saisies à la main pour le jeu | MIT, comme le code |

Ces fichiers sont une version simplifiée et reprojetée (mètres autour de la Grand-Place) des données d'origine.
Ils restent une base de données dérivée sous **ODbL** : si vous les modifiez et les redistribuez, la version
modifiée doit rester sous ODbL et l'attribution doit rester visible.

Attribution à garder dans le jeu et dans toute copie :

> Données © contributeurs OpenStreetMap (ODbL), Overture Maps Foundation ; adresses © Région de Bruxelles-Capitale (CC BY 4.0) ; styles et hauteurs des bâtiments : urban.brussels (Inventaire du patrimoine, Building height / UrbIS 3D).
