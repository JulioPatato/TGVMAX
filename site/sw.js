// Rend le site installable et utilisable hors connexion.
// Le réseau passe toujours en premier, pour afficher les places les plus récentes.
// La copie gardée ne sert que si le réseau échoue ou ne répond pas en 12 secondes.
const COPIE = 'tgvmax-1';
const FICHIERS = ['./', 'trajets.js', 'places.csv', 'infos.json', 'meteo.json', 'villes.json', 'icone.svg', 'polices/polices.css', 'polices/sofia-sans.woff2', 'polices/sofia-sans-extra-condensed.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(COPIE).then(c => Promise.allSettled(FICHIERS.map(f => c.add(new Request(f, { cache: 'no-cache' }))))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(l => Promise.all(l.filter(n => n.startsWith('tgvmax-') && n !== COPIE).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const q = e.request;
  if (q.method !== 'GET' || !q.url.startsWith(self.registration.scope)) return;
  const reseau = fetch(q.url, { cache: 'no-cache' }).then(async r => {
    if (r.ok) { const copie = r.clone(); e.waitUntil(caches.open(COPIE).then(c => c.put(q.url, copie)).catch(() => {})); }
    return r;
  });
  // L'en-tête X-Copie permet à la page de dire que ces places viennent de la copie.
  const garde = async () => {
    const r = await caches.match(q.url, { ignoreSearch: true }); if (!r) return;
    const h = new Headers(r.headers); h.set('X-Copie', '1');
    return new Response(r.body, { status: r.status, headers: h });
  };
  const attente = new Promise(ok => setTimeout(ok, 12000)).then(garde).then(r => r || reseau);
  e.respondWith(Promise.race([reseau, attente]).catch(async err => { const r = await garde(); if (r) return r; throw err; }));
});
