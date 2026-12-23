# Patato Max

**Où partir en TGV MAX ?**

Un site qui propose des week-ends en train à 0 € avec l'abonnement MAX JEUNE : destination au hasard ou choisie, aller et retour assortis, changements de gare, météo sur place.

Le site se met à jour tout seul chaque matin (`.github/workflows/site.yml`) : places de la SNCF, puis météo.

Il s'installe aussi comme une appli, depuis le bouton « Installer l'appli » (`site/appli.webmanifest`, `site/sw.js`). Hors connexion, il montre les dernières places gardées.

## Mise en route
Dans **Settings → Pages**, choisir **GitHub Actions** comme source, puis lancer « Mettre le site à jour » dans l'onglet **Actions**.

## Essayer sur son ordinateur
```sh
python3 outils/actualiser.py site
pip install -r outils/requirements.txt && python3 outils/meteo.py site
python3 -m http.server -d site
```

## Sources
- Places : [SNCF Voyageurs, MAX JEUNE et MAX SENIOR](https://ressources.data.sncf.com/explore/dataset/tgvmax/), licence ODbL.
- Météo : modèle GFS de la NOAA, domaine public.
- Gares et villes (`outils/gares.csv`, `site/villes.json`) : [trainline-eu/stations](https://github.com/trainline-eu/stations), licence ODbL.
- Contours de la carte : Natural Earth, domaine public.

Site personnel et non officiel, sans lien avec la SNCF.
