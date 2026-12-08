/* Servicearbeider. Holder selve appen tilgjengelig uten nett, men lar
   sidelisten gå rett på nettet så den alltid er fersk. */
/* Navnet MÅ endres når appen blir endret. Skalet blir servert fra den
   lagrede kopien uten å spørre nettet, så et uendret navn betyr at alle som
   har appen på hjem-skjermen fortsetter med den gamle utgaven på ubestemt
   tid – også etter at en ny er lagt ut. */
const CACHE = 'hauge-maskin-v27';
const SKALET = [
  './',
  './index.html',
  './styles.css',
  './nav.js',
  './nokkel.js',
  './lastar.js',
  './sidelista.js',
  './oppdatering.js',
  './app.js',
  './kiosk.js',
  './manifest.webmanifest',
  './assets/logo-trim.png',
  './assets/icon.png',
  /* Åpningssekvensen skal virke uten nett også. Uten modellen her faller
     den tilbake til flat logo ute på en jobb uten dekning – som er nettopp
     der appen brukes mest. */
  './assets/hm-logo.glb'
];

self.addEventListener('install', (e) => {
  /* cache: 'reload' går forbi nettleserens egen mellomlager. addAll går ellers
     gjennom den, og GitHub Pages lar nettleseren holde en fil i ti minutter
     (max-age=600). Rett etter et slipp kan den nye servicearbeideren da lagre
     forrige utgave av app.js under det nye navnet, og alle med appen på
     hjem-skjermen kjører gammel kode helt til neste navnebytte. */
  const friske = SKALET.map((u) => new Request(u, { cache: 'reload' }));
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(friske)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((namn) => Promise.all(namn.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);

  // Sidelisten og versjonsfilen skal alltid hentes ferske, med den lagrede
  // kopien som reserve
  const alltidFersk =
    url.hostname === 'raw.githubusercontent.com' ||
    url.pathname.endsWith('/versjon.json');
  if (alltidFersk) {
    /* Lagret under adressen uten spørredel. Oppdater-knappen legger på ?t=
       for å gå forbi GitHubs mellomlager, og før ble hver slik adresse en ny
       kopi på en halv megabyte – mens reservekopien aldri ble funnet, fordi
       neste adresse var en annen. Bare svar som er ok, blir lagret: et 429
       skal ikke bli reservekopien.

       waitUntil: når svaret er levert, kan nettleseren stoppe
       servicearbeideren når den vil, og lagringen ville da blitt avbrutt.
       Kaster den likevel, skal svaret fra nettet gå fram – ikke byttes ut
       med den gamle kopien, eller med ingenting, i .catch under. */
    const nokkel = url.origin + url.pathname;
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (res.ok) {
            const kopi = res.clone();
            const lagring = caches.open(CACHE).then((c) => c.put(nokkel, kopi));
            try {
              e.waitUntil(lagring);
            } catch { /* lagringen går likevel, bare uten å holde oss i live */ }
          }
          return res;
        })
        .catch(() => caches.match(nokkel))
    );
    return;
  }

  /* Selve appen: lagret kopi først, så nettet.
     Merk at dette bare gjelder vårt eget opphav. Innlogging og status går
     til navet, altså et annet opphav, og skal ALDRI havne her – et lagret
     svar om hvem du er ville overlevd både utlogging og at noen sperret
     deg. De faller gjennom til nettet av seg selv. */
  if (e.request.method === 'GET' && url.origin === self.location.origin) {
    e.respondWith(caches.match(e.request).then((treff) => treff || fetch(e.request)));
  }
});
