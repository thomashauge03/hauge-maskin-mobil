# Hauge Maskin Nettbrett

En egen app for Android-nettbrett som står fast på jobben og bare skal brukes
til Hauge Maskin. Nettbrettet er låst til appen, omtrent som en
bestillingsskjerm: ingen hjemskjerm, ingen statuslinje, ingen andre apper. Etter
en omstart starter det rett i appen, låst.

- **Pakke:** `no.haugemaskin.nettbrett`, navn «Hauge Maskin Nettbrett». Den kan
  ligge ved siden av telefonappen (`no.haugemaskin.mobil`). Telefonappen har
  ingenting av dette i seg.
- **Samme kode:** lista, innloggingen og gruppene er de samme som i
  telefonappen. Kiosk-delen ligger i `android/app/src/nettbrett/` og
  `www/kiosk.js`.
- **Last ned:** fra hjemmesida (haugemaskin.no/app, samme kode som
  telefonappen), eller rett fra
  [utgivelsen på GitHub](https://github.com/thomashauge03/hauge-maskin-mobil/releases/tag/nettbrett-v1.19.3).
- **Slipp:** egen utgivelse med taggen `nettbrett-v<versjon>`, **aldri merket
  som «latest»**. «latest» er telefonappens, og nedlastingslenka i
  `versjon.json` peker dit. Oppdater så `nettbrett`-feltet i `versjon.json`.
- **Bygg:** `npm run apk:nettbrett` gir
  `android/app/build/outputs/apk/nettbrett/release/app-nettbrett-release.apk`.
  Sjekk signaturen som for telefonappen.

## Sette opp et nettbrett

Låsen virker bare når appen er **enhetseier** på nettbrettet. Det kan den bare
bli på et nettbrett som er tilbakestilt og **ikke har noen konto** på seg –
heller ikke Google- eller Samsung-konto.

1. **Tilbakestill nettbrettet** til fabrikkinnstillinger.
2. Gå gjennom oppstarten, men **hopp over Google-kontoen** (og Samsung-kontoen)
   hver gang den blir foreslått. Koble til wifi.
3. Slå på **utvikleralternativer**: Innstillinger → Om nettbrettet →
   trykk sju ganger på Byggnummer. Slå så på **USB-feilsøking** under
   Utvikleralternativer.
4. Koble nettbrettet til PC-en med USB og godta spørsmålet om feilsøking på
   nettbrettet.
5. Installer appen og gjør den til enhetseier:

   ```
   adb install Hauge-Maskin-Nettbrett-<versjon>.apk
   adb shell dpm set-device-owner no.haugemaskin.nettbrett/no.haugemaskin.mobil.KioskAdmin
   ```

   Svaret skal begynne med `Success: Device owner set`. Står det at det finnes
   kontoer, ligger det en konto på nettbrettet – fjern den, eller tilbakestill
   på nytt. Rett etter en omstart kan Android svare det samme selv uten konto;
   vent et minutt og prøv igjen.
6. **Åpne appen.** Den låser seg med en gang og ber om en **admin-PIN** (4 til 8
   sifre). Skriv den ned et trygt sted – glemmes den, må nettbrettet
   tilbakestilles.
7. **Logg inn** med kiosk-brukeren (se under).
8. **Trykk på et av systemene i lista én gang.** Kommer Chromes
   velkomstskjerm, går du gjennom den og avslår det som er valgfritt. Da åpner
   systemene seg rett når de ansatte trykker på dem.
9. Slå gjerne av USB-feilsøking igjen (lås opp → **Innstillinger**).

## Kiosk-brukeren

Ikke logg inn med en ansatts egen konto. Lag en egen bruker, for eksempel
«Verksted-nettbrett», og legg den i en **egen gruppe** under **Appen** i
adminbordet. Gi gruppa bare de nettstedene nettbrettet skal vise. Da ser
nettbrettet bare det, og ingen ansatt får tilgangen til en annen med seg.

Når nettbrettet er låst, finnes det ingen **Logg ut**, så de ansatte kan ikke
logge ut kiosk-brukeren ved et uhell.

## Låse opp og låse igjen

- **Låse opp:** Hold fingeren på **HM-logoen** øverst i fem sekunder, og tast
  admin-PIN-en. Det virker også på innloggingsskjermen.
- Mens nettbrettet er låst opp, står det en **rød linje nederst**:
  - **Lås nå**
  - **Innstillinger**, for wifi, lysstyrke, oppdateringer og så videre
  - **Bytt PIN**
  - **Fjern lås** (se under). Heter «Fjern kiosk» i 1.19.2.
- **Låser seg selv:** 15 minutter etter at du låste opp, også om du står inne i
  Innstillinger og har gått fra det. Etter en omstart er det alltid låst.
- Fem feil PIN-er på rad gir ett minutts venting før neste forsøk.

## Ta nettbrettet ut av kiosk-modus

Lås opp → **Fjern lås** → tast PIN-en. Da er appen ikke lenger enhetseier,
låsen og skjermlåsfritaket er borte, og appen kan avinstalleres som en vanlig
app. Ingen tilbakestilling trengs. Gå deretter inn og avinstaller appen, eller
velg hvilken hjemskjerm nettbrettet skal bruke.

Det går ikke an å slå låsen på igjen fra appen. Android lar bare appen bli
enhetseier på et nettbrett uten konto, så da må nettbrettet tilbakestilles
og settes opp på nytt som under [Sette opp et nettbrett](#sette-opp-et-nettbrett).
Til det daglige brukes derfor **Lås nå**.

## Oppdateringer

Nettbrettet spør aldri om telefonappen. Det leser bare sitt eget felt i
`www/versjon.json`:

```json
"nettbrett": {
  "versjon": "1.20.0",
  "apk": "https://github.com/thomashauge03/hauge-maskin-mobil/releases/latest/download/Hauge-Maskin-Nettbrett-1.20.0.apk",
  "endringar": "…"
}
```

Mangler feltet, får nettbrettet ingen melding om ny versjon. Det blir aldri
påbudt: et låst nettbrett skal ikke stå stengt foran en nedlasting som ingen
ansatte kan installere.

Det røde feltet om ny versjon vises bare når nettbrettet er låst opp. Admin
låser opp, trykker **Last ned** og installerer over den gamle. Enhetseier og
PIN blir med.

## Det som ikke er på plass ennå

- **HM-logoen inne i systemene** sender til telefonappen. På nettbrettet
  kommer du tilbake til lista med Tilbake-knappen.
- **Chrome er åpen bak låsen.** Systemene åpnes i Chrome, så Chrome må slippe
  gjennom. Fra menyen i et system kan man komme seg til vanlig Chrome og surfe,
  men ikke ut av låsen. Enhetseieren kan senere sette en adresseliste i Chrome
  (`URLAllowlist`) hvis det blir et problem.
- **Få hjelp** (RustDesk) er ikke sluppet gjennom låsen.

## Teknisk

- `KioskPlugin` (Java) gjør låsingen: `startLockTask`, Chrome på lista over
  tillatte apper, fast hjemskjerm (`addPersistentPreferredActivity`),
  skjermlås av. Appen kjører alltid i hjem-oppgaven. Starter den som en vanlig
  app, flytter den seg dit først. Ellers lager Android en kopi når låsen
  slippes, og appen laster på nytt.
- Opplåsing bruker bare `stopLockTask`. Tar man appen ut av lista over
  tillatte pakker mens den er låst, avslutter Android oppgaven.
- Låsing etter 15 minutter skjer på to måter: en tidtaker i appen, og en
  systemalarm (`KioskVakt`) i tilfelle prosessen er borte. Android kan skyve
  alarmen inntil ti minutter, så den er bare reserve.
- PIN-en lagres som en saltet, gjentatt SHA-256 (`KioskRegel`), aldri i klartekst.
- I testbygg tar `lasOpp` imot `testMs`, så selvlåsingen kan prøves uten å
  vente i 15 minutter. Utgivelsesbygg ser bort fra den.
- Testet på emulatoren (Android 14): låst ved start, Hjem og Oversikt gjør
  ingenting, opplåsing uten omstart av appen, Innstillinger, «Lås nå»,
  selvlåsing fra Innstillinger, omstart rett i appen låst, Chrome bak låsen,
  feil PIN avvist ved «Fjern lås», og riktig PIN fjerner enhetseieren.
