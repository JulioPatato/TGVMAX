"""Télécharge les places MAX JEUNE du jour et écrit places.csv + infos.json pour la page.
Usage : python3 -I actualiser.py DOSSIER_SORTIE"""
import csv, json, os, sys, urllib.request
ICI = os.path.dirname(os.path.abspath(__file__))
API = 'https://ressources.data.sncf.com/api/explore/v2.1/catalog/datasets/tgvmax'
def lire(url):
    with urllib.request.urlopen(url, timeout=120) as r:
        return json.load(r)
sortie = sys.argv[1]
os.makedirs(sortie, exist_ok=True)
maj = lire(API)['metas']['default']['data_processed']
places = lire(API + '/exports/json?where=od_happy_card%3D%22OUI%22')
if len(places) < 1000:
    sys.exit(f'Seulement {len(places)} places reçues : fichier suspect, ne pas publier.')
gares = {g['code']: g for g in csv.DictReader(open(os.path.join(ICI, 'gares.csv'), encoding='utf-8'))}
lignes, vues = set(), {}
for p in places:
    for c, n in ((p['origine_iata'], p['origine']), (p['destination_iata'], p['destination'])):
        if c in gares:
            g = gares[c]
            vues[c] = [g['gare'], g['ville'], float(g['lat']), float(g['lon']), int(g['rang']), g['type']]
        else:  # gare inconnue : affichée dans la liste, sans point sur la carte
            vues[c] = [n.title(), n.title(), None, None, 1, '']
    lignes.add((p['date'], p['train_no'], p['origine_iata'], p['destination_iata'], p['heure_depart'], p['heure_arrivee']))
lignes = sorted(lignes)
with open(os.path.join(sortie, 'places.csv'), 'w', encoding='utf-8') as f:
    f.write('date,train,de,vers,depart,arrivee\n' + ''.join(','.join(l) + '\n' for l in lignes))
infos = {'maj': maj, 'places': len(lignes), 'debut': lignes[0][0], 'fin': lignes[-1][0], 'gares': vues}
json.dump(infos, open(os.path.join(sortie, 'infos.json'), 'w', encoding='utf-8'), ensure_ascii=False)
print(json.dumps({k: v for k, v in infos.items() if k != 'gares'}), 'gares sans position :', [c for c in vues if c not in gares])
