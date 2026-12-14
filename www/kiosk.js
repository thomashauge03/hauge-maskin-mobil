/* Hauge Maskin Nettbrett – admin-delen av kiosk-låsen.

   Låsen selv står i KioskPlugin.java og finnes bare i nettbrett-utgaven av
   appen. Her er det admin ser:

   - Første gang (ingen PIN valgt): en skjerm som ber om ny admin-PIN. Den kan
     ikke lukkes – uten PIN kommer ingen ut igjen.
   - Hold fingeren på HM-logoen i fem sekunder → tast PIN → låst opp.
   - Mens det er låst opp: en rød linje nederst med Lås nå, Hold åpen,
     Innstillinger, Bytt PIN og Fjern lås. Etter 15 minutter låses
     nettbrettet av seg selv – med mindre admin har valgt Hold åpen, som
     varer til Lås nå (også gjennom en omstart).

   I telefonappen og i nettleseren finnes ikke pluginen, og da gjør denne fila
   ingenting. Se docs/nettbrett.md. */
(function () {
  const cap = window.Capacitor;
  if (!cap || !cap.isPluginAvailable || !cap.isPluginAvailable('Kiosk')) return;
  const Kiosk = cap.Plugins.Kiosk;
  const $ = (id) => document.getElementById(id);

  const HOLD_MS = 5000;
  let sist = null;    // siste status fra pluginen
  let modus = null;   // hva PIN-skjermen gjør nå: 'velg' | 'bytt' | 'lasOpp' | 'fjern'

  document.body.classList.add('nettbrett');

  /* ---------- Status ---------- */
  async function oppdater() {
    try {
      vis(await Kiosk.status());
    } catch { /* uten svar beholder vi det vi viste */ }
  }

  function klokke(ms) {
    return new Date(ms).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' });
  }

  // Åpen: de 15 minuttene går, eller admin har valgt «Hold åpen»
  const erApen = (s) => !!(s && s.enhetseier && (s.holdApen || s.opplastTil > Date.now()));

  function vis(s) {
    sist = s;
    const opplast = erApen(s);
    // Låst: ingen Logg ut og ingen nedlastinger for de ansatte. Se styles.css.
    document.body.classList.toggle('kiosk-laast', s.enhetseier && !opplast);

    $('kioskBar').hidden = !opplast;
    $('kioskBar').classList.toggle('kiosk-bar-hold', !!s.holdApen);
    if (opplast) {
      $('kioskBarTekst').textContent = s.holdApen
        ? 'Holdes åpen – låses først når du trykker Lås nå'
        : `Låst opp – låses igjen kl. ${klokke(s.opplastTil)}`;
    }
    // «Hold åpen» trengs ikke når det alt holdes åpent
    $('kioskHold').hidden = !!s.holdApen;

    $('omKiosk').hidden = false;
    $('omKioskSvar').textContent = !s.enhetseier
      ? 'Ikke satt opp'
      : s.holdApen ? 'Holdes åpen til du låser'
      : opplast ? `Låst opp til ${klokke(s.opplastTil)}` : 'Låst';

    // Første gang: PIN-en må velges før noe annet
    if (s.enhetseier && !s.harPin) apnePin('velg');
    else if (modus === 'velg') lukkPin();
  }

  /* ---------- PIN-skjermen ---------- */
  const TEKST = {
    velg: ['Velg admin-PIN', 'Nettbrettet er låst som kiosk. Velg en PIN på 4 til 8 sifre – den trengs for å låse det opp. Glemmer du den, må nettbrettet tilbakestilles.', 'Lagre PIN'],
    bytt: ['Ny admin-PIN', 'Velg en ny PIN på 4 til 8 sifre.', 'Lagre PIN'],
    lasOpp: ['Lås opp', 'Tast admin-PIN-en. Nettbrettet låser seg igjen av seg selv etter 15 minutter.', 'Lås opp'],
    fjern: ['Fjern lås', 'Låsen blir borte for godt, og nettbrettet blir et vanlig nettbrett igjen. Appen kan da avinstalleres. Skal det låses igjen, må nettbrettet settes opp på nytt. Tast admin-PIN-en for å bekrefte.', 'Fjern låsen']
  };

  function apnePin(ny) {
    if (modus === ny && !$('kioskPin').hidden) return;
    modus = ny;
    const [tittel, tekst, knapp] = TEKST[ny];
    $('kioskPinTittel').textContent = tittel;
    $('kioskPinTekst').textContent = tekst;
    $('kioskPinOk').textContent = knapp;
    const toGanger = ny === 'velg' || ny === 'bytt';
    $('kioskPin2').hidden = !toGanger;
    $('kioskPinAvbryt').hidden = ny === 'velg';
    $('kioskPin1').value = '';
    $('kioskPin2').value = '';
    feil('');
    $('kioskPin').hidden = false;
    setTimeout(() => $('kioskPin1').focus(), 50);
  }

  function lukkPin() {
    modus = null;
    $('kioskPin').hidden = true;
    $('kioskPin1').value = '';
    $('kioskPin2').value = '';
    feil('');
  }

  function feil(melding) {
    $('kioskPinFeil').textContent = melding;
    $('kioskPinFeil').hidden = !melding;
  }

  // Meldingen fra Java-siden, uten «Error:»-støyen rundt
  const melding = (e) => String((e && e.message) || e || 'Noe gikk galt').replace(/^Error:\s*/, '');

  $('kioskPinSkjema').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pin = $('kioskPin1').value.trim();
    const knapp = $('kioskPinOk');
    if (knapp.disabled) return;

    if ((modus === 'velg' || modus === 'bytt')) {
      if (!/^[0-9]{4,8}$/.test(pin)) return feil('PIN-en må være 4 til 8 sifre.');
      if (pin !== $('kioskPin2').value.trim()) return feil('De to er ikke like.');
    }

    knapp.disabled = true;
    try {
      if (modus === 'velg' || modus === 'bytt') {
        vis(await Kiosk.settPin({ pin }));
        lukkPin();
      } else if (modus === 'lasOpp') {
        const s = await Kiosk.lasOpp({ pin });
        lukkPin();
        vis(s);
      } else if (modus === 'fjern') {
        const s = await Kiosk.fjern({ pin });
        lukkPin();
        vis(s);
        alert('Kiosk-oppsettet er fjernet. Nettbrettet er et vanlig nettbrett igjen.');
      }
    } catch (err) {
      feil(melding(err));
      $('kioskPin1').value = '';
      $('kioskPin1').focus();
    } finally {
      knapp.disabled = false;
    }
  });

  $('kioskPinAvbryt').addEventListener('click', () => {
    if (modus !== 'velg') lukkPin();
  });

  /* ---------- Hold på logoen ----------
     Fem sekunder, uten å flytte fingeren. Ingen synlig knapp: de ansatte skal
     ikke komme borti den, og det er ingenting her for dem uten PIN-en. */
  function holdLogo(el) {
    let tid = null;
    const slipp = () => { clearTimeout(tid); tid = null; };
    el.addEventListener('pointerdown', () => {
      slipp();
      tid = setTimeout(() => {
        tid = null;
        if (!sist || !sist.enhetseier || !sist.harPin) return;
        if (erApen(sist)) return; // allerede åpen
        apnePin('lasOpp');
      }, HOLD_MS);
    });
    for (const h of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(h, slipp);
    // Ellers åpner Android «lagre bilde»-menyen etter et langt trykk
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.style.webkitTouchCallout = 'none';
    el.style.userSelect = 'none';
    el.draggable = false;
  }
  // Både i toppen og på innloggingsskjermen – admin skal komme inn uansett
  for (const el of document.querySelectorAll('.topp .logo, #port .port-logo')) holdLogo(el);

  /* ---------- Admin-linja ---------- */
  $('kioskLas').addEventListener('click', async () => {
    try { vis(await Kiosk.las()); } catch (err) { alert(melding(err)); }
  });
  $('kioskInnst').addEventListener('click', async () => {
    try { await Kiosk.apneInnstillinger(); } catch (err) { alert(melding(err)); }
  });
  $('kioskHold').addEventListener('click', async () => {
    if (!confirm('Holde nettbrettet åpent til du trykker «Lås nå»? Det låser seg ikke av seg selv, heller ikke etter en omstart.')) return;
    try { vis(await Kiosk.holdApen()); } catch (err) { alert(melding(err)); }
  });
  $('kioskByttPin').addEventListener('click', () => apnePin('bytt'));
  $('kioskFjern').addEventListener('click', () => apnePin('fjern'));

  /* ---------- Oppdatering ----------
     «Last ned» i feltet om ny versjon. På et kiosk-nettbrett henter appen
     den nye versjonen og installerer den selv (KioskOppdatering.java), uten
     nettleser. app.js spør her først; svarer vi false, går den den vanlige
     veien via nettleseren. */
  function oppdateringFeilet(tekst) {
    $('oppdateringLast').disabled = false;
    $('oppdateringLast').textContent = 'Prøv igjen';
    $('oppdateringDetalj').textContent = tekst;
  }
  window.HM_KIOSK_OPPDATER = async (info) => {
    if (!sist || !sist.enhetseier || !info || !info.apk) return false;
    $('oppdateringLast').disabled = true;
    $('oppdateringLast').textContent = 'Laster ned …';
    $('oppdateringDetalj').textContent = 'Henter og installerer. Appen starter på nytt av seg selv om litt.';
    try {
      await Kiosk.oppdater({ url: info.apk });
      $('oppdateringLast').textContent = 'Installerer …';
    } catch (err) {
      oppdateringFeilet(melding(err));
    }
    return true;
  };
  Kiosk.addListener('oppdatering', (s) => { if (s && s.feil) oppdateringFeilet(s.feil); });

  /* ---------- I gang ---------- */
  Kiosk.addListener('endret', vis);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) oppdater(); });
  // Klokka i linja og overgangen til låst når de 15 minuttene er ute
  setInterval(() => { if (sist && sist.opplastTil) oppdater(); }, 30_000);
  oppdater();
})();
