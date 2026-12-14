/* Hauge Maskin Nettbrett i jsdom: kiosk.js og nettbrett-delen av app.js.
   Kiosk-pluginen er byttet ut med en vi styrer. Kjøres med `npm test`. */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const WWW = path.join(__dirname, '..', 'www');
const HTML = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const SKRIPT = ['nav.js', 'nokkel.js', 'sidelista.js', 'oppdatering.js', 'app.js', 'kiosk.js'].map((f) =>
  fs.readFileSync(path.join(WWW, f), 'utf8')
);
const VERSJON = (fs.readFileSync(path.join(WWW, 'app.js'), 'utf8').match(/^const VERSJON = '([^']+)';/m) || [])[1];

const vent = (ms) => new Promise((ferdig) => setTimeout(ferdig, ms));
async function til(vilkaar, hva) {
  for (let i = 0; i < 300; i++) {
    if (vilkaar()) return;
    await vent(10);
  }
  assert.fail(`ventet for lenge på ${hva}`);
}

/* Kiosk-pluginen slik Java-siden svarer. tilstand kan endres underveis. */
function lagKiosk(tilstand) {
  const kall = [];
  const lyttere = [];
  const svar = () => ({ ...tilstand });
  return {
    kall,
    tilstand,
    lyttere,
    plugin: {
      status: async () => { kall.push(['status']); return svar(); },
      settPin: async ({ pin }) => { kall.push(['settPin', pin]); tilstand.harPin = true; return svar(); },
      lasOpp: async ({ pin }) => {
        kall.push(['lasOpp', pin]);
        if (pin !== '2468') throw new Error('Feil PIN.');
        tilstand.laast = false;
        tilstand.opplastTil = Date.now() + 15 * 60_000;
        return svar();
      },
      las: async () => { kall.push(['las']); tilstand.laast = true; tilstand.opplastTil = 0; tilstand.holdApen = false; return svar(); },
      holdApen: async () => { kall.push(['holdApen']); tilstand.laast = false; tilstand.opplastTil = 0; tilstand.holdApen = true; return svar(); },
      fjern: async ({ pin }) => { kall.push(['fjern', pin]); tilstand.enhetseier = false; return svar(); },
      apneInnstillinger: async () => { kall.push(['apneInnstillinger']); },
      oppdater: async ({ url }) => {
        kall.push(['oppdater', url]);
        if (tilstand.oppdateringFeil) throw new Error(tilstand.oppdateringFeil);
      },
      addListener: (navn, f) => { lyttere.push([navn, f]); return { remove() {} }; }
    }
  };
}

/* versjon: det versjon.json svarer. kiosk: null = telefonappen (ingen plugin). */
function lag({ versjon, kiosk, nativ = true, lager = {} }, t) {
  const dom = new JSDOM(HTML, {
    url: 'https://thomashauge03.github.io/hauge-maskin-mobil/',
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  const w = dom.window;
  if (t) t.after(() => w.close());
  for (const [k, v] of Object.entries(lager)) w.localStorage.setItem(k, v);

  w.fetch = async (url) => {
    const u = String(url);
    const s = u.includes('versjon.json') ? { status: 200, json: versjon }
      : u.includes('sider.json') ? { status: 200, json: { pages: [] } }
      : { status: 404 };
    return { ok: s.status === 200, status: s.status, json: async () => s.json ?? null };
  };
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  w.console.warn = () => {};
  w.alert = () => {};

  if (nativ) {
    w.Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      isPluginAvailable: (navn) => navn === 'Kiosk' && !!kiosk,
      Plugins: kiosk ? { Kiosk: kiosk.plugin } : {}
    };
  }
  for (const kode of SKRIPT) w.eval(kode);
  return w;
}

const $ = (w, id) => w.document.getElementById(id);

const MED_NETTBRETT = {
  versjon: '99.0.0',
  minimum: '99.0.0',
  apk: 'https://example.invalid/Hauge-Maskin-99.0.0.apk',
  endringar: 'Telefonen',
  nettbrett: { versjon: '99.0.0', apk: 'https://example.invalid/Hauge-Maskin-Nettbrett-99.0.0.apk', endringar: 'Nettbrettet' }
};

test('telefonappen: kiosk.js gjør ingenting', async (t) => {
  const w = lag({ versjon: { versjon: VERSJON }, kiosk: null }, t);
  await vent(50);
  assert.equal(w.document.body.classList.contains('nettbrett'), false);
  assert.equal($(w, 'kioskBar').hidden, true);
  assert.equal($(w, 'kioskPin').hidden, true);
  assert.equal($(w, 'omKiosk').hidden, true);
});

test('telefonappen: påbudt oppdatering virker som før', async (t) => {
  const w = lag({ versjon: MED_NETTBRETT, kiosk: null }, t);
  await til(() => !$(w, 'paabudt').hidden, 'påbudt-skjermen');
});

test('nettbrettet: aldri påbudt, og banneret gjelder nettbrett-APK-en', async (t) => {
  const k = lagKiosk({ enhetseier: false, laast: false, harPin: false, opplastTil: 0, sperretTil: 0 });
  const w = lag({ versjon: MED_NETTBRETT, kiosk: k }, t);
  await til(() => !$(w, 'oppdatering').hidden, 'oppdateringsbanneret');
  assert.equal($(w, 'paabudt').hidden, true);
  assert.equal($(w, 'oppdateringDetalj').textContent, 'Nettbrettet');
});

test('nettbrettet: uten eget felt i versjon.json tilbys ingenting', async (t) => {
  const k = lagKiosk({ enhetseier: false, laast: false, harPin: false, opplastTil: 0, sperretTil: 0 });
  const { nettbrett, ...bareTelefon } = MED_NETTBRETT;
  const w = lag({ versjon: bareTelefon, kiosk: k, lager: { 'hm-minimum': '99.0.0' } }, t);
  await vent(100);
  assert.equal($(w, 'paabudt').hidden, true);
  assert.equal($(w, 'oppdatering').hidden, true);
});

test('ikke satt opp som kiosk: ingen PIN-skjerm, og Om sier fra', async (t) => {
  const k = lagKiosk({ enhetseier: false, laast: false, harPin: false, opplastTil: 0, sperretTil: 0 });
  const w = lag({ versjon: { versjon: VERSJON }, kiosk: k }, t);
  await til(() => !$(w, 'omKiosk').hidden, 'kiosk-raden i Om');
  assert.equal($(w, 'omKioskSvar').textContent, 'Ikke satt opp');
  assert.equal($(w, 'kioskPin').hidden, true);
  assert.equal(w.document.body.classList.contains('kiosk-laast'), false);
});

test('første gang: PIN må velges, og skjermen kan ikke lukkes', async (t) => {
  const k = lagKiosk({ enhetseier: true, laast: true, harPin: false, opplastTil: 0, sperretTil: 0 });
  const w = lag({ versjon: { versjon: VERSJON }, kiosk: k }, t);
  await til(() => !$(w, 'kioskPin').hidden, 'PIN-skjermen');
  assert.equal($(w, 'kioskPinAvbryt').hidden, true);
  assert.equal($(w, 'kioskPin2').hidden, false);
  assert.ok(w.document.body.classList.contains('kiosk-laast'));

  // Ulike PIN-er stoppes før de når Java-siden
  $(w, 'kioskPin1').value = '2468';
  $(w, 'kioskPin2').value = '2469';
  $(w, 'kioskPinOk').click();
  await vent(20);
  assert.equal($(w, 'kioskPinFeil').textContent, 'De to er ikke like.');
  assert.equal(k.kall.some(([n]) => n === 'settPin'), false);

  $(w, 'kioskPin2').value = '2468';
  $(w, 'kioskPinOk').click();
  await til(() => $(w, 'kioskPin').hidden, 'at PIN-skjermen lukkes');
  assert.deepEqual(k.kall.find(([n]) => n === 'settPin'), ['settPin', '2468']);
});

test('hold på logoen i fem sekunder, tast PIN: låst opp, med admin-linja', async (t) => {
  const k = lagKiosk({ enhetseier: true, laast: true, harPin: true, opplastTil: 0, sperretTil: 0 });
  const w = lag({ versjon: { versjon: VERSJON }, kiosk: k }, t);
  await til(() => w.document.body.classList.contains('kiosk-laast'), 'låst');

  // Kort trykk gjør ingenting
  const logo = w.document.querySelector('.topp .logo');
  const timere = [];
  const ekteSett = w.setTimeout;
  w.setTimeout = (f, ms) => { if (ms === 5000) { timere.push(f); return 1; } return ekteSett(f, ms); };
  logo.dispatchEvent(new w.Event('pointerdown'));
  logo.dispatchEvent(new w.Event('pointerup'));
  assert.equal(timere.length, 1);
  // Fem sekunder holdt
  logo.dispatchEvent(new w.Event('pointerdown'));
  timere[1]();
  w.setTimeout = ekteSett;
  assert.equal($(w, 'kioskPin').hidden, false);
  assert.equal($(w, 'kioskPinTittel').textContent, 'Lås opp');

  // Feil PIN: meldingen fra Java-siden, fortsatt låst
  $(w, 'kioskPin1').value = '1111';
  $(w, 'kioskPinOk').click();
  await til(() => $(w, 'kioskPinFeil').textContent === 'Feil PIN.', 'feilmeldingen');
  assert.equal($(w, 'kioskBar').hidden, true);

  $(w, 'kioskPin1').value = '2468';
  $(w, 'kioskPinOk').click();
  await til(() => !$(w, 'kioskBar').hidden, 'admin-linja');
  assert.equal($(w, 'kioskPin').hidden, true);
  assert.equal(w.document.body.classList.contains('kiosk-laast'), false);

  // Lås nå
  $(w, 'kioskLas').click();
  await til(() => $(w, 'kioskBar').hidden, 'at linja forsvinner');
  assert.ok(w.document.body.classList.contains('kiosk-laast'));
});

test('Hold åpen: spør først, holder åpent uten klokkeslett, og Lås nå låser', async (t) => {
  const k = lagKiosk({ enhetseier: true, laast: false, harPin: true, opplastTil: Date.now() + 15 * 60_000, sperretTil: 0 });
  const w = lag({ versjon: { versjon: VERSJON }, kiosk: k }, t);
  await til(() => !$(w, 'kioskBar').hidden, 'admin-linja');
  assert.match($(w, 'kioskBarTekst').textContent, /^Låst opp – låses igjen kl\./);
  assert.equal($(w, 'kioskHold').hidden, false);

  // Sier admin nei, skjer ingenting
  w.confirm = () => false;
  $(w, 'kioskHold').click();
  await vent(20);
  assert.equal(k.kall.some(([n]) => n === 'holdApen'), false);

  w.confirm = () => true;
  $(w, 'kioskHold').click();
  await til(() => $(w, 'kioskBar').classList.contains('kiosk-bar-hold'), 'hold-linja');
  assert.match($(w, 'kioskBarTekst').textContent, /Holdes åpen/);
  assert.equal($(w, 'kioskHold').hidden, true);
  assert.equal($(w, 'omKioskSvar').textContent, 'Holdes åpen til du låser');
  assert.equal(w.document.body.classList.contains('kiosk-laast'), false);

  $(w, 'kioskLas').click();
  await til(() => $(w, 'kioskBar').hidden, 'at linja forsvinner');
  assert.ok(w.document.body.classList.contains('kiosk-laast'));
  assert.equal($(w, 'kioskBar').classList.contains('kiosk-bar-hold'), false);
});

test('holdes åpen etter en omstart: linja står, og logoen ber ikke om PIN', async (t) => {
  const k = lagKiosk({ enhetseier: true, laast: false, harPin: true, opplastTil: 0, holdApen: true, sperretTil: 0 });
  const w = lag({ versjon: { versjon: VERSJON }, kiosk: k }, t);
  await til(() => !$(w, 'kioskBar').hidden, 'admin-linja');
  assert.equal(w.document.body.classList.contains('kiosk-laast'), false);
  const logo = w.document.querySelector('.topp .logo');
  const timere = [];
  const ekteSett = w.setTimeout;
  w.setTimeout = (f, ms) => { if (ms === 5000) { timere.push(f); return 1; } return ekteSett(f, ms); };
  logo.dispatchEvent(new w.Event('pointerdown'));
  timere[0]();
  w.setTimeout = ekteSett;
  assert.equal($(w, 'kioskPin').hidden, true);
});

test('låst: Logg ut og nedlastingen er skjult for de ansatte', async (t) => {
  const k = lagKiosk({ enhetseier: true, laast: true, harPin: true, opplastTil: 0, sperretTil: 0 });
  const w = lag({ versjon: { versjon: VERSJON }, kiosk: k }, t);
  await til(() => w.document.body.classList.contains('kiosk-laast'), 'låst');
  const css = fs.readFileSync(path.join(WWW, 'styles.css'), 'utf8');
  for (const valg of ['#omLoggUt', '.portUt', '#oppdatering', '#omSjekk']) {
    assert.ok(css.includes(`body.kiosk-laast ${valg}`), `${valg} skjules ikke`);
  }
});

test('kiosk-nettbrettet: Last ned installerer i appen, uten nettleser', async (t) => {
  const k = lagKiosk({ enhetseier: true, laast: false, harPin: true, holdApen: true, opplastTil: 0, sperretTil: 0 });
  const w = lag({ versjon: MED_NETTBRETT, kiosk: k }, t);
  const aapnet = [];
  w.open = (url) => { aapnet.push(url); };
  await til(() => !$(w, 'oppdatering').hidden, 'oppdateringsbanneret');
  await til(() => w.document.body.classList.contains('nettbrett') && !$(w, 'kioskBar').hidden, 'status fra pluginen');
  $(w, 'oppdateringLast').click();
  await til(() => k.kall.some((c) => c[0] === 'oppdater'), 'oppdater-kallet');
  assert.deepEqual(k.kall.find((c) => c[0] === 'oppdater'), ['oppdater', MED_NETTBRETT.nettbrett.apk]);
  await til(() => $(w, 'oppdateringLast').textContent === 'Installerer …', 'installerer-teksten');
  assert.equal($(w, 'oppdateringLast').disabled, true);
  assert.deepEqual(aapnet, []);
});

test('kiosk-nettbrettet: feil ved oppdatering vises, og knappen kan prøves igjen', async (t) => {
  const k = lagKiosk({ enhetseier: true, laast: false, harPin: true, holdApen: true, opplastTil: 0, sperretTil: 0,
    oppdateringFeil: 'Fikk ikke hentet den nye versjonen (svar 404).' });
  const w = lag({ versjon: MED_NETTBRETT, kiosk: k }, t);
  await til(() => !$(w, 'oppdatering').hidden && !$(w, 'kioskBar').hidden, 'banner og status');
  $(w, 'oppdateringLast').click();
  await til(() => $(w, 'oppdateringLast').textContent === 'Prøv igjen', 'Prøv igjen');
  assert.equal($(w, 'oppdateringLast').disabled, false);
  assert.equal($(w, 'oppdateringDetalj').textContent, 'Fikk ikke hentet den nye versjonen (svar 404).');
});

test('ikke enhetseier: Last ned går via nettleseren som før', async (t) => {
  const k = lagKiosk({ enhetseier: false, laast: false, harPin: false, opplastTil: 0, sperretTil: 0 });
  const w = lag({ versjon: MED_NETTBRETT, kiosk: k }, t);
  const aapnet = [];
  w.open = (url) => { aapnet.push(url); };
  await til(() => !$(w, 'oppdatering').hidden && !$(w, 'omKiosk').hidden, 'banner og status');
  $(w, 'oppdateringLast').click();
  await til(() => aapnet.length === 1, 'nettleseren');
  assert.equal(aapnet[0], MED_NETTBRETT.nettbrett.apk);
  assert.equal(k.kall.some((c) => c[0] === 'oppdater'), false);
});
