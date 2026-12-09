/* Nøkkeldelen av HM-snutten, slik den faktisk limes inn i systemene.
   Hele twa/hm-snutt.html lastes i jsdom. Lukkeren gjør ingenting der,
   fordi referreren ikke er appens. Kjøres med `npm test`. */

const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const SNUTT = fs.readFileSync(path.join(__dirname, '..', 'twa', 'hm-snutt.html'), 'utf8');

/* Snutten setter tidtakere på 3 og 4 sekunder. Lukkes ikke vinduet, venter
   testkjøringen på dem. */
const aapne = [];
afterEach(() => { while (aapne.length) aapne.pop().close(); });

const SKJEMA = `
  <input id="sok" type="search" placeholder="Søk">
  <form id="skjema">
    <input id="epost" type="email">
    <input id="passord" type="password">
    <button type="submit">Logg inn</button>
  </form>`;

/* jsdom har ingen layout. Felt med data-skjult er usynlige, resten får en
   størrelse – ellers ville snutten trodd at ingenting var synlig. */
function side(innhald = SKJEMA, url = 'https://rorlager.vercel.app/logg-inn') {
  const dom = new JSDOM(`<!DOCTYPE html><html><head></head><body>${SNUTT}${innhald}</body></html>`, {
    url,
    runScripts: 'dangerously'
  });
  const { window } = dom;
  aapne.push(window);
  window.HTMLElement.prototype.getBoundingClientRect = function () {
    const skjult = this.hasAttribute('data-skjult');
    return { width: skjult ? 0 : 200, height: skjult ? 0 : 40, top: 100, bottom: 140, left: 20, right: 220, x: 20, y: 100 };
  };
  return window;
}

/* Slik Chrome faktisk leverer kanalen, målt på emulator (Chrome 113):
   først en vindusmelding med TOM data og porten, med opphavet
   android-app://<vert>/no.haugemaskin.mobil – så kommer hilsenen fra
   appen på porten. heiPaaPorten: false er formen dokumentasjonen beskriver,
   der hilsenen står i selve vindusmeldingen; den skal også virke.
   Chrome sender uten avsendervindu (source === null), også målt; en ramme
   i sida har alltid et. */
const APPEN = 'android-app://rorlager.vercel.app/no.haugemaskin.mobil';

function kobleTil(window, { nokkel = true, opphav = APPEN, heiPaaPorten = true, kilde = null } = {}) {
  const sendt = [];
  const port = { onmessage: null, postMessage: (m) => sendt.push(JSON.parse(m)) };
  const hei = JSON.stringify({ type: 'hm-hei', v: 1, nokkel });
  const e = new window.Event('message');
  Object.defineProperty(e, 'data', { value: heiPaaPorten ? '' : hei });
  Object.defineProperty(e, 'origin', { value: opphav });
  Object.defineProperty(e, 'ports', { value: [port] });
  Object.defineProperty(e, 'source', { value: kilde });
  window.dispatchEvent(e);
  if (heiPaaPorten && port.onmessage) port.onmessage({ data: hei });
  return { sendt, svar: (m) => port.onmessage && port.onmessage({ data: JSON.stringify(m) }) };
}

const knapp = (window) => window.document.getElementById('hm-nokkel');
/* Både klassen og stilen: stilen styrer synligheten selv der en streng CSP
   ville stoppet den innlagte <style>. */
const synleg = (window) => !!knapp(window) && knapp(window).className === 'synleg'
  && knapp(window).style.display !== 'none';
/* Snutten samler endringer i sida til neste bilde (requestAnimationFrame,
   eller 16 ms der den ikke finnes, som i jsdom). */
const tikk = () => new Promise((r) => setTimeout(r, 40));

test('ingen knapp uten melding fra appen', () => {
  const w = side();
  assert.equal(knapp(w), null);
});

test('ingen knapp når meldingen har et fremmed opphav', () => {
  const w = side();
  kobleTil(w, { opphav: 'https://ond.example' });
  assert.equal(knapp(w), null);
});

test('en annen app blir ikke hørt på', () => {
  const w = side();
  kobleTil(w, { opphav: 'android-app://rorlager.vercel.app/no.haugemaskin.mobil.ond' });
  assert.equal(knapp(w), null);
});

test('hilsenen kan også stå i selve vindusmeldingen', () => {
  const w = side();
  kobleTil(w, { opphav: w.location.origin, heiPaaPorten: false });
  assert.equal(synleg(w), true);
});

test('uten passordfelt blir det aldri lagt noe inn i sida', () => {
  const w = side('<form><input id="navn" type="text"></form>');
  kobleTil(w);
  assert.equal(knapp(w), null);
  assert.equal(w.document.getElementById('hm-nokkel-stil'), null);
});

test('ingen knapp når appen ikke har nøkkel til denne sida', () => {
  const w = side();
  kobleTil(w, { nokkel: false });
  assert.equal(synleg(w), false);
});

test('knappen kommer når det finnes et synlig passordfelt', () => {
  const w = side();
  kobleTil(w);
  assert.equal(synleg(w), true);
});

test('nettbrett-appen blir hørt på, som telefonappen', () => {
  const w = side();
  kobleTil(w, { opphav: 'android-app://rorlager.vercel.app/no.haugemaskin.nettbrett' });
  assert.equal(synleg(w), true);
});

test('en app som bare likner nettbrett-appen blir ikke hørt på', () => {
  const w = side();
  kobleTil(w, { opphav: 'android-app://rorlager.vercel.app/no.haugemaskin.nettbrettx' });
  assert.equal(knapp(w), null);
});

test('ingen knapp når passordfeltet er usynlig', () => {
  const w = side(SKJEMA.replace('id="passord"', 'id="passord" data-skjult'));
  kobleTil(w);
  assert.equal(synleg(w), false);
});

test('knappen går når passordfeltet går', async () => {
  const w = side();
  kobleTil(w);
  w.document.getElementById('skjema').remove();
  await tikk();
  assert.equal(synleg(w), false);
});

test('et trykk ber appen om nøkkelen', () => {
  const w = side();
  const { sendt } = kobleTil(w);
  knapp(w).click();
  assert.deepEqual(sendt.filter((m) => m.type === 'hm-hent'), [{ type: 'hm-hent' }]);
});

/* Til «Siste forsøk» i appen: sida sier fra hva den så. */
test('sida sier fra at den fikk hilsenen, og hva den ser', () => {
  const w = side();
  const { sendt } = kobleTil(w);
  const klar = sendt.find((m) => m.type === 'hm-klar');
  assert.ok(klar, 'ingen hm-klar');
  assert.equal(klar.opphav, APPEN);
  assert.equal(klar.passordfelt, true);
  assert.equal(klar.nyttPassord, false);
  assert.equal(klar.nokkel, true);
  assert.equal(klar.sti, '/logg-inn');
});

test('sida sier fra når den avviser en melding, og hvorfor', () => {
  const w = side();
  const { sendt } = kobleTil(w, { opphav: 'https://ond.example' });
  const avvist = sendt.find((m) => m.type === 'hm-avvist');
  assert.ok(avvist, 'ingen hm-avvist');
  assert.equal(avvist.opphav, 'https://ond.example');
  assert.equal(knapp(w), null);
});

test('sida sier fra når knappen blir vist', () => {
  const w = side();
  const { sendt } = kobleTil(w);
  assert.equal(sendt.filter((m) => m.type === 'hm-vist').length, 1);
});

test('stien blir grov: ingen e-post, tall eller lange koder', () => {
  const w = side(SKJEMA, 'https://rorlager.vercel.app/brukere/ola@hauge.no/reset/abcdefghijklmnopqrst/42');
  const { sendt } = kobleTil(w);
  assert.equal(sendt.find((m) => m.type === 'hm-klar').sti, '/brukere/…/reset/…');
});

test('vanlige stier kommer fram som de er', () => {
  for (const [url, sti] of [['https://a.no/', '/'], ['https://a.no/logg-inn', '/logg-inn'], ['https://a.no/admin/', '/admin/']]) {
    const w = side(SKJEMA, url);
    const { sendt } = kobleTil(w);
    assert.equal(sendt.find((m) => m.type === 'hm-klar').sti, sti);
  }
});

test('sida sier hvor lenge etter lasting hilsenen kom', () => {
  const w = side();
  const { sendt } = kobleTil(w);
  const klar = sendt.find((m) => m.type === 'hm-klar');
  assert.equal(klar.v, 2);
  assert.equal(typeof klar.t, 'number');
  assert.equal(typeof klar.lastet, 'number');
});

test('ingenting sida sender til appen inneholder innloggingen', () => {
  const w = side();
  const { sendt, svar } = kobleTil(w);
  knapp(w).click();
  svar({ type: 'hm-nokkel', epost: 'ola@hauge.no', passord: 'hemmelig' });
  assert.equal(w.document.getElementById('passord').value, 'hemmelig');
  svar({ type: 'hm-hei', v: 1, nokkel: true }); // en ny hilsen med feltene fylt ut
  const alt = JSON.stringify(sendt);
  assert.ok(sendt.filter((m) => m.type === 'hm-klar').length === 2, alt);
  assert.ok(!alt.includes('ola@hauge.no') && !alt.includes('hemmelig'), alt);
});

test('en ramme i sida får ikke svar, selv med port', () => {
  const w = side();
  const { sendt } = kobleTil(w, { opphav: 'https://ramme.example', kilde: {} });
  assert.deepEqual(sendt, []);
  assert.equal(knapp(w), null);
});

test('en feil i feilsøkingen stopper ikke knappen', () => {
  const w = side();
  w.performance.now = () => { throw new Error('tull'); };
  const { sendt } = kobleTil(w);
  assert.equal(synleg(w), true);
  assert.equal(sendt.filter((m) => m.type === 'hm-klar').length, 0);
});

test('svaret fyller e-post og passord', () => {
  const w = side();
  const { svar } = kobleTil(w);
  knapp(w).click();
  svar({ type: 'hm-nokkel', epost: 'ola@hauge.no', passord: 'hemmelig' });
  assert.equal(w.document.getElementById('epost').value, 'ola@hauge.no');
  assert.equal(w.document.getElementById('passord').value, 'hemmelig');
});

test('søkefeltet før skjemaet blir ikke rørt', () => {
  const w = side();
  const { svar } = kobleTil(w);
  knapp(w).click();
  svar({ type: 'hm-nokkel', epost: 'ola@hauge.no', passord: 'hemmelig' });
  assert.equal(w.document.getElementById('sok').value, '');
});

test('React får input-hendelser for feltene', () => {
  const w = side();
  let hendingar = 0;
  w.document.getElementById('epost').addEventListener('input', () => hendingar++);
  w.document.getElementById('passord').addEventListener('input', () => hendingar++);
  const { svar } = kobleTil(w);
  knapp(w).click();
  svar({ type: 'hm-nokkel', epost: 'ola@hauge.no', passord: 'hemmelig' });
  assert.equal(hendingar, 2);
});

test('skjemaet blir aldri sendt inn', () => {
  const w = side();
  let sendtInn = 0;
  w.document.getElementById('skjema').addEventListener('submit', (e) => { e.preventDefault(); sendtInn++; });
  const { svar } = kobleTil(w);
  knapp(w).click();
  svar({ type: 'hm-nokkel', epost: 'ola@hauge.no', passord: 'hemmelig' });
  assert.equal(sendtInn, 0);
});

test('et svar ingen har bedt om, blir ikke fylt inn', () => {
  const w = side();
  const { svar } = kobleTil(w);
  svar({ type: 'hm-nokkel', epost: 'ola@hauge.no', passord: 'hemmelig' });
  assert.equal(w.document.getElementById('passord').value, '');
});

test('forsvinner passordfeltet mellom trykk og svar, blir ingenting rørt', async () => {
  const w = side();
  const { svar } = kobleTil(w);
  knapp(w).click();
  w.document.getElementById('passord').setAttribute('data-skjult', '');
  svar({ type: 'hm-nokkel', epost: 'ola@hauge.no', passord: 'hemmelig' });
  assert.equal(w.document.getElementById('epost').value, '');
  assert.equal(w.document.getElementById('passord').value, '');
  assert.equal(knapp(w).textContent, 'Fant ikke innloggingen');
});

test('passordfeltet som kommer etter hilsenen får knappen', async () => {
  const w = side('<div id="rot"></div>');
  kobleTil(w);
  assert.equal(knapp(w), null);
  w.document.getElementById('rot').innerHTML = SKJEMA;
  await tikk();
  assert.equal(synleg(w), true);
});

test('et nei fra appen står på knappen', () => {
  const w = side();
  const { svar } = kobleTil(w);
  knapp(w).click();
  svar({ type: 'hm-nokkel', feil: 'Ingen nøkkel er lagt inn i appen.' });
  assert.equal(knapp(w).textContent, 'Ingen nøkkel er lagt inn i appen.');
});

test('uten svar innen tre sekunder sier knappen fra', () => {
  const w = side();
  const planlagt = [];
  w.setTimeout = (fn, ms) => { planlagt.push({ fn, ms }); return planlagt.length; };
  kobleTil(w);
  knapp(w).click();
  const vakt = planlagt.find((p) => p.ms === 3000);
  assert.ok(vakt, 'ingen tidsgrense på 3000 ms');
  vakt.fn();
  assert.equal(knapp(w).textContent, 'Åpne sida fra appen på nytt');
});

test('et svar som kommer etter tidsgrensen, blir ikke fylt inn', () => {
  const w = side();
  const planlagt = [];
  w.setTimeout = (fn, ms) => { planlagt.push({ fn, ms }); return planlagt.length; };
  const { svar } = kobleTil(w);
  knapp(w).click();
  planlagt.find((p) => p.ms === 3000).fn();
  svar({ type: 'hm-nokkel', epost: 'ola@hauge.no', passord: 'hemmelig' });
  assert.equal(w.document.getElementById('passord').value, '');
});

test('ingen knapp på en side for nytt passord', () => {
  const w = side(`
    <form>
      <input id="epost" type="email">
      <input id="gammelt" type="password" autocomplete="current-password">
      <input id="nytt" type="password" autocomplete="new-password">
    </form>`);
  kobleTil(w);
  assert.equal(synleg(w), false);
});

test('knappen kommer tilbake når innloggingen kommer tilbake', async () => {
  const w = side('<div id="rot"></div>');
  const { svar } = kobleTil(w);
  const rot = w.document.getElementById('rot');
  rot.innerHTML = SKJEMA;
  await tikk();
  knapp(w).click();
  svar({ type: 'hm-nokkel', epost: 'ola@hauge.no', passord: 'hemmelig' });
  assert.equal(synleg(w), false);
  rot.innerHTML = '<p>Innlogget</p>';      // innloggingen gikk gjennom
  await tikk();
  rot.innerHTML = SKJEMA;                  // logget ut igjen, samme side
  await tikk();
  assert.equal(synleg(w), true);
});

test('en feil i sida tar ikke ned knappen', () => {
  const w = side();
  const { svar } = kobleTil(w);
  knapp(w).click();
  // Et svar med tull skal gi beskjed, ikke kaste
  assert.doesNotThrow(() => svar({ type: 'hm-nokkel', epost: 123, passord: { x: 1 } }));
});

test('etter vellykket utfylling går knappen bort', () => {
  const w = side();
  const { svar } = kobleTil(w);
  knapp(w).click();
  svar({ type: 'hm-nokkel', epost: 'ola@hauge.no', passord: 'hemmelig' });
  assert.equal(synleg(w), false);
});
