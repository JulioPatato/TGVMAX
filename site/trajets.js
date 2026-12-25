// Assemble les places à 0 € en allers-retours. Sans accès à la page : testable seul.
(function (root) {
  const JOUR = 1440;
  const enMin = (d, h) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 60000 + +h.slice(0, 2) * 60 + +h.slice(3, 5);
  const plusJours = (d, n) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + n)).toISOString().slice(0, 10);

  function charger(csv, gares) {
    const parVille = new Map(), parLien = new Map();
    const ajoute = (m, k, v) => { const l = m.get(k); l ? l.push(v) : m.set(k, [v]); };
    for (const ligne of csv.trim().split('\n').slice(1)) {
      const [date, train, de, vers, h1, h2] = ligne.split(',');
      const g1 = gares[de], g2 = gares[vers];
      if (!g1 || !g2 || g1[1] === g2[1]) continue;
      const dep = enMin(date, h1);
      let arr = enMin(date, h2);
      if (arr < dep) arr += JOUR;
      const t = { date, train, de, vers, h1, h2, dep, arr, v1: g1[1], v2: g2[1] };
      ajoute(parVille, date + '|' + t.v1, t);
      ajoute(parLien, date + '|' + t.v1 + '|' + t.v2, t);
    }
    return { parVille, parLien };
  }

  // Temps minimum entre deux trains : même gare 20 min, autre gare 1 h à Paris, 45 min ailleurs (30 à Lille).
  function marge(a, b) {
    if (a.train === b.train) return 0;
    if (a.vers === b.de) return 20;
    return a.v2 === 'Paris' ? 60 : a.v2 === 'Lille' ? 30 : 45;
  }
  const faire = trains => ({ trains, dep: trains[0].dep, arr: trains[trains.length - 1].arr });
  const enchaine = (a, b) => b.dep - a.arr >= marge(a, b);

  // Retire un horaire si un autre part plus tard, arrive plus tôt et n'a pas plus de trains.
  const utiles = l => l.filter((a, i) => !l.some((b, j) => i !== j && b.dep >= a.dep && b.arr <= a.arr && b.trains.length <= a.trains.length && b.trains[0].v1 === a.trains[0].v1 && b.trains.at(-1).v2 === a.trains.at(-1).v2
    && (b.dep > a.dep || b.arr < a.arr || b.trains.length < a.trains.length || j < i))).sort((a, b) => a.dep - b.dep);

  function depuis(P, ville, date, direct) {
    const r = new Map(), put = (v, x) => r.has(v) ? r.get(v).push(x) : r.set(v, [x]);
    for (const a of P.parVille.get(date + '|' + ville) || []) {
      put(a.v2, faire([a]));
      if (!direct) for (const b of P.parVille.get(date + '|' + a.v2) || [])
        if (b.v2 !== ville && enchaine(a, b)) put(b.v2, faire([a, b]));
    }
    return r;
  }
  function entre(P, de, vers, date, direct) {
    const r = (P.parLien.get(date + '|' + de + '|' + vers) || []).map(t => faire([t]));
    if (!direct) for (const a of P.parVille.get(date + '|' + de) || [])
      if (a.v2 !== vers) for (const b of P.parLien.get(date + '|' + a.v2 + '|' + vers) || []) if (enchaine(a, b)) r.push(faire([a, b]));
    return r;
  }

  // o : { ville, aller, retour, allerMoins, allerPlus, retourMoins, retourPlus, h1, h2, direct, maintenant }
  function chercher(P, rangs, o) {
    const allers = new Map(), pr = o.proches, dm = o.departs || new Map([[o.ville, 0]]);
    // Un kilomètre à finir par ses propres moyens : 25 min d'attente, puis 50 km/h.
    const bout = v => pr && pr.km.get(v) ? 1.5 * (25 + 1.2 * pr.km.get(v)) : 0;
    // Même chose entre la ville de départ et une gare voisine. « dom » : ces minutes, à ajouter avant l'aller ou après le retour.
    const dom = v => dm.get(v) ? 25 + 1.2 * dm.get(v) : 0, bord = (x, v) => { x.dom = dom(v); return x; };
    // Depuis une gare voisine, on ne repasse pas par la ville de départ et on ne va pas dans une autre gare voisine.
    const utile = (x, q) => q === o.ville || !x.trains.some(t => t.v1 === o.ville || t.v2 === o.ville), permis = (q, v) => q === o.ville || !dm.has(v);
    // L'heure minimale choisie ne vaut que pour le jour principal, pas pour les jours ajoutés.
    for (const [i, d] of [[0, o.aller], o.allerMoins && [1, plusJours(o.aller, -1)], o.allerPlus && [1, plusJours(o.aller, 1)]].filter(Boolean)) {
      if (d >= o.retour) continue;
      for (const q of dm.keys()) for (const [v, l] of depuis(P, q, d, o.direct)) {
        if (!permis(q, v)) continue;
        const ok = l.filter(x => utile(x, q) && x.dep > o.maintenant && (i || x.dep >= enMin(d, o.h1)));
        const c = pr ? pr.km.has(v) && pr.dest : rangs[v] && v;
        if (ok.length && c) allers.set(c, (allers.get(c) || []).concat(ok.map(x => bord(x, q))));
      }
    }
    const res = [];
    for (const [v, l] of allers) {
      const ret = [[0, o.retour], o.retourMoins && [1, plusJours(o.retour, -1)], o.retourPlus && [1, plusJours(o.retour, 1)]].filter(Boolean)
        .flatMap(([i, d]) => (pr ? [...pr.km.keys()] : [v]).flatMap(q => [...dm.keys()].filter(z => permis(z, q)).flatMap(z => entre(P, q, z, d, o.direct).filter(x => utile(x, z)).map(x => bord(x, z)))).filter(x => i || x.dep >= enMin(d, o.h2)));
      if (!ret.length) continue;
      // Au moins une nuit sur place : partir et rentrer le même samedi ne compte pas.
      const nuit = (a, b) => a.trains.at(-1).date < b.trains[0].date;
      const A = utiles(l.filter(a => ret.some(b => nuit(a, b)))), R = utiles(ret.filter(b => l.some(a => nuit(a, b))));
      // Meilleur couple : le plus de temps sur place, une heure de train coûtant 1 h 30.
      let best = null;
      A.forEach((a, i) => R.forEach((b, j) => {
        // Sans aucun bout de trajet à part, le couple passe devant tous les autres.
        const ba = bout(a.trains.at(-1).v2) + 1.5 * a.dom, bb = bout(b.trains[0].v1) + 1.5 * b.dom;
        const s = (ba || bb ? 0 : 1e6) - ba - bb + b.dep - a.arr - 1.5 * (a.arr - a.dep + b.arr - b.dep);
        if (b.dep - a.arr >= 180 && nuit(a, b) && (!best || s > best.s)) best = { s, i, j };
      }));
      if (best) res.push({ ville: v, rang: rangs[v] || 1, allers: A, retours: R, a: best.i, r: best.j, aller: o.aller, retour: o.retour });
    }
    return res;
  }
  // Pour une destination précise : y a-t-il au moins un aller, au moins un retour (heures non prises en compte) ?
  function sens(P, o, dest) {
    const dm = o.departs ? [...o.departs.keys()].filter(v => v !== dest) : [o.ville], j = (d, ...n) => n.filter(x => x !== null).map(x => plusJours(d, x));
    return {
      aller: j(o.aller, 0, o.allerMoins ? -1 : null, o.allerPlus ? 1 : null).some(d => dm.some(v => entre(P, v, dest, d, o.direct).some(x => x.dep > o.maintenant))),
      retour: j(o.retour, 0, o.retourMoins ? -1 : null, o.retourPlus ? 1 : null).some(d => dm.some(v => entre(P, dest, v, d, o.direct).length > 0))
    };
  }
  root.Trajets = { sens, charger, chercher, enMin, plusJours };
})(typeof module === 'object' ? module.exports : window);
