"""Prévisions météo par ville pour la page, écrites dans meteo.json.
Source : modèle GFS de la NOAA (données publiques sur AWS), 16 jours, maille 0,25°.
Prérequis : pip install eccodes eccodeslib numpy
Usage : python3 meteo.py DOSSIER_SORTIE   (après actualiser.py, qui écrit infos.json)"""
import datetime as dt, json, math, os, sys, tempfile, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
import eccodes
B = 'https://noaa-gfs-bdp-pds.s3.amazonaws.com'
sortie = sys.argv[1]
def lire(url, plage=None):
    for essai in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'Range': plage} if plage else {}), timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404 or essai == 3: raise
        except OSError:
            if essai == 3: raise
        time.sleep(2 ** essai)
def base(run, h): return f'{B}/gfs.{run:%Y%m%d}/{run:%H}/atmos/gfs.t{run:%H}z.pgrb2.0p25.f{h:03d}'
# Dernier calcul complet (publié jusqu'à 384 h)
t = dt.datetime.now(dt.timezone.utc).replace(minute=0, second=0, microsecond=0)
t = t.replace(hour=t.hour // 6 * 6)
for _ in range(8):
    try: lire(base(t, 384) + '.idx'); break
    except urllib.error.HTTPError: t -= dt.timedelta(hours=6)
else: sys.exit('Aucun calcul GFS complet trouvé.')
infos = json.load(open(os.path.join(sortie, 'infos.json'), encoding='utf-8'))
pts = {}
for g in infos['gares'].values():
    if g[2] is not None and g[4]: pts.setdefault(g[1], []).append((g[2], g[3]))
pts = {v: (sum(p[0] for p in l) / len(l), sum(p[1] for p in l) / len(l)) for v, l in pts.items()}
def indice(lat, lon): return round((90 - lat) * 4) * 1440 + round((lon % 360) * 4) % 1440
def etape(h):
    lignes = lire(base(t, h) + '.idx').decode().splitlines()
    res = {}
    for i, l in enumerate(lignes):
        c = l.split(':')
        nom = {'DSWRF:surface': 'soleil', 'TMAX:2 m above ground': 'tmax', 'APCP:surface': 'pluie'}.get(c[3] + ':' + c[4])
        # DSWRF : moyenne sur 6 h ; SUNSD n'est pas utilisé car il compte du soleil même sous un ciel couvert.
        if not nom or not c[5].startswith(f'{h - 6}-{h} '): continue
        m = eccodes.codes_new_from_message(lire(base(t, h), f"bytes={c[1]}-{int(lignes[i + 1].split(':')[1]) - 1}"))
        assert (eccodes.codes_get(m, 'Ni'), eccodes.codes_get(m, 'Nj'), eccodes.codes_get(m, 'latitudeOfFirstGridPointInDegrees')) == (1440, 721, 90), 'grille inattendue'
        v = eccodes.codes_get_values(m); eccodes.codes_release(m)
        res[nom] = {n: float(v[indice(*p)]) for n, p in pts.items()}
    assert len(res) == 3, (h, list(res))
    return t + dt.timedelta(hours=h), res
# Deux tranches de jour : 6-12 h et 12-18 h UTC
heures = [h for h in range(6, 385, 6) if (t + dt.timedelta(hours=h)).hour in (12, 18)]
with ThreadPoolExecutor(6) as ex: etapes = dict(ex.map(etape, heures))
def ciel_clair(lat, lon, d):
    """Rayonnement moyen par ciel dégagé entre 6 h et 18 h UTC (formule de Haurwitz), en W/m2."""
    dec = math.radians(-23.44) * math.cos(2 * math.pi * (d.timetuple().tm_yday + 10) / 365)
    p, somme = math.radians(lat), 0
    for k in range(72):
        z = math.sin(p) * math.sin(dec) + math.cos(p) * math.cos(dec) * math.cos(math.radians(15 * (6 + (k + .5) / 6 - 12) + lon))
        if z > 0: somme += 1098 * z * math.exp(-.057 / z)
    return somme / 72
# Par ville et par jour : [% de l'ensoleillement d'un ciel dégagé, température maximale, pluie en mm de 6 h à 18 h UTC]
villes = {}
for n, (lat, lon) in pts.items():
    for f in etapes:
        if f.hour != 18 or f - dt.timedelta(hours=6) not in etapes: continue
        a, b = etapes[f - dt.timedelta(hours=6)], etapes[f]
        s = (a['soleil'][n] + b['soleil'][n]) / 2 / ciel_clair(lat, lon, f)
        villes.setdefault(n, {})[f'{f:%Y-%m-%d}'] = [min(100, round(100 * s)), round(max(a['tmax'][n], b['tmax'][n]) - 273.15), round(a['pluie'][n] + b['pluie'][n], 1)]
fin = max(next(iter(villes.values())))
json.dump({'calcul': t.isoformat(), 'fin': fin, 'villes': villes}, open(os.path.join(sortie, 'meteo.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('calcul', t, 'jusqu’au', fin, len(villes), 'villes')
