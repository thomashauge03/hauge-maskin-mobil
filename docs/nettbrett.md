# Hauge Maskin Nettbrett

En egen app for Android-nettbrett som står fast på jobben og bare skal brukes
til Hauge Maskin. Nettbrettet er låst til appen, omtrent som en
bestillingsskjerm: ingen hjemskjerm, ingen varsler, ingen andre apper. Etter
en omstart starter det rett i appen, låst.

Fra 1.19.5 viser statuslinja klokke og batteri (varslene kan fortsatt ikke dras
ned), og skjermen slukker aldri av seg selv – bare med av/på-knappen (fra
1.19.6 også mens nettbrettet er låst opp). Et trykk
på knappen igjen vekker det rett i appen. La nettbrettet stå i lader.

- **Pakke:** `no.haugemaskin.nettbrett`, navn «Hauge Maskin Nettbrett». Den kan
  ligge ved siden av telefonappen (`no.haugemaskin.mobil`). Telefonappen har
  ingenting av dette i seg.
- **Samme kode:** lista, innloggingen og gruppene er de samme som i
  telefonappen. Kiosk-delen ligger i `android/app/src/nettbrett/` og
  `www/kiosk.js`.
- **Last ned:** fra hjemmesida (haugemaskin.no/app, samme kode som
  telefonappen), eller rett fra
  [utgivelsen på GitHub](https://github.com/thomashauge03/hauge-maskin-mobil/releases/tag/nettbrett-v1.19.4).
- **Sette opp:** med [QR-koden](https://thomashauge03.github.io/hauge-maskin-mobil/oppsett.html),
  se under.
- **Slipp:** egen utgivelse med taggen `nettbrett-v<versjon>`, **aldri merket
  som «latest»**. «latest» er telefonappens, og nedlastingslenka i
  `versjon.json` peker dit. Oppdater så `nettbrett`-feltet i `versjon.json`.
- **Bygg:** `npm run apk:nettbrett` gir
  `android/app/build/outputs/apk/nettbrett/release/app-nettbrett-release.apk`.
  Sjekk signaturen som for telefonappen.

## Sette opp et nettbrett

Låsen virker bare når appen er **enhetseier** på nettbrettet. Det er to veier
dit. Bruk QR-koden når du kan.

### Med QR-kode (fra 1.19.4, ingen PC)

Åpne **[siden med QR-koden](https://thomashauge03.github.io/hauge-maskin-mobil/oppsett.html)**
på en PC eller telefon, eller skriv den ut. Siden henter alltid nyeste
nettbrett-versjon fra `versjon.json`.

1. Start med et **nytt eller tilbakestilt** nettbrett som står på
   velkomstskjermen. Et nettbrett som er i bruk, må tilbakestilles først. Det
   er bare velkomstskjermen som har QR-leseren.
2. **Trykk seks ganger raskt** på et tomt sted på velkomstskjermen. Da åpner
   det seg en QR-leser. Kommer den ikke, koble til wifi og prøv igjen.
3. **Skann koden.** Nettbrettet henter appen fra GitHub, sjekker at den er
   signert med vår nøkkel og gjør den til enhetseier. Hopp over Google-kontoen.
4. Når oppsettet er ferdig, starter nettbrettet i appen, som ber om admin-PIN.
   Fortsett fra punkt 6 under.

Skriver du inn wifi på siden, kobler nettbrettet seg til av seg selv. Passordet
ligger da i QR-koden, men lagres og sendes ikke noe sted. Ikke la en utskrift
ligge framme.

QR-koden ber Android la alle systemappene være på (Chrome trengs), hoppe over
introduksjonsskjermene og bruke norsk og Oslo-tid. Appen svarer på
oppsettets to spørsmål i `KioskOppsett`.

### Med PC og kabel

Denne veien krever at det **ikke ligger noen konto** på nettbrettet – heller
ikke Google- eller Samsung-konto. Et nettbrett i bruk trenger ikke tilbakestilles:
fjern alle kontoene under Innstillinger → Kontoer først. De kan legges inn
igjen når appen er enhetseier.

1. **Tilbakestill nettbrettet** til fabrikkinnstillinger, eller fjern kontoene.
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
  - **Hold åpen** (fra 1.19.4, se under)
  - **Innstillinger**, for wifi, lysstyrke, oppdateringer og så videre
  - **Bytt PIN**
  - **Fjern lås** (se under). Heter «Fjern kiosk» i 1.19.2.
- **Låser seg selv:** 15 minutter etter at du låste opp, også om du står inne i
  Innstillinger og har gått fra det. Etter en omstart er det låst, med mindre
  du har valgt Hold åpen.
- Fem feil PIN-er på rad gir ett minutts venting før neste forsøk.

### Hold åpen

Skal nettbrettet stå åpent lenge, for eksempel til vedlikehold, trykker du
**Hold åpen**. Da låser det seg ikke etter 15 minutter, heller ikke etter en
omstart. Linja blir mørkere og sier «Holdes åpen». Trykk **Lås nå** når du er
ferdig. Appen er fortsatt enhetseier hele tiden, så låsen kommer tilbake uten
PC og uten tilbakestilling. Hjem-knappen fører fortsatt til appen.

Bruk Hold åpen i stedet for Fjern lås, med mindre nettbrettet skal ut av drift.

### eSIM og mobilnett

Lås opp → **Hold åpen** → **Innstillinger** → Tilkoblinger → SIM-behandling →
**Legg til eSIM**, og skann QR-koden fra operatøren. Mens du står i
Innstillinger er låsen av, så kameraet og alle valgene virker. Gå tilbake til
appen og trykk **Lås nå** når du er ferdig. Ikke prøvd på et ekte nettbrett
ennå.

### Kamera i systemene

Systemene kan bruke kameraet mens nettbrettet er låst: «Ta bilde» i et skjema
åpner kamera-appen, og QR-skanning rett på siden virker. Fra 1.19.7 har
Chrome kameratilgang på forhånd, så Android spør aldri «Tillate Chrome å ta
bilder?» – en ansatt kan altså ikke slå kameraet av ved et uhell. Kamera-appen
står også på lista over apper som slipper gjennom låsen. Nettsiden spør selv én
gang i Chrome («… vil bruke kameraet»); trykk **Tillat** første gang, så huskes
det for den siden. De ansatte har ingen egen kamera-knapp.

## Ta nettbrettet ut av kiosk-modus

Lås opp → **Fjern lås** → tast PIN-en. Da er appen ikke lenger enhetseier,
låsen og skjermlåsfritaket er borte, skjermen får tilbake tidsavbruddet den
hadde før, og appen kan avinstalleres som en vanlig
app. Ingen tilbakestilling trengs. Gå deretter inn og avinstaller appen, eller
velg hvilken hjemskjerm nettbrettet skal bruke.

Det går ikke an å slå låsen på igjen fra appen. Nettbrettet må settes opp på
nytt som under [Sette opp et nettbrett](#sette-opp-et-nettbrett): med
QR-koden etter en tilbakestilling, eller med PC-en etter at kontoene er
fjernet. Skal nettbrettet bare stå åpent en stund, bruk **Hold åpen**.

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

Det røde feltet om ny versjon vises bare når nettbrettet er låst opp og en
bruker er logget inn. Admin låser opp og trykker **Last ned**.

- **Fra 1.19.6:** appen henter den nye versjonen og installerer den selv, uten
  nettleser og uten spørsmål. Etter et halvt minutt eller så starter den på
  nytt, låst (eller åpen, hvis Hold åpen er på). Enhetseier og PIN blir med.
  Den installerer bare APK-er fra våre egne `nettbrett-v…`-utgivelser på
  GitHub, med samme pakke og nøkkel, og bare en nyere versjon
  (`KioskOppdatering`, `KioskRegel.gyldigOppdatering`).
- **1.19.5 og eldre** åpnet nedlastingen i nettleseren. På Galaxy-nettbrettet
  skjedde det ingenting da, så overgangen fra 1.19.5 må gjøres én gang til med
  kabel: USB-feilsøking på (Innstillinger → Utvikleralternativer), så
  `adb install -r Hauge-Maskin-Nettbrett-<versjon>.apk`.

## Det som ikke er på plass ennå

- **QR-oppsettet er ikke prøvd på et ekte nettbrett.** Appens svar på
  oppsettets spørsmål og QR-innholdet er testet hver for seg, men selve
  skanningen kan bare prøves på et nettbrett på velkomstskjermen.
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
- Hold åpen er et flagg (`holdApen`) i appens lager, ikke i minnet. Derfor
  overlever det en omstart. `las()` fjerner det.
- QR-oppsett: `KioskOppsett` svarer `PROVISIONING_MODE_FULLY_MANAGED_DEVICE`
  på `GET_PROVISIONING_MODE` og gjør appen til fast hjem-skjerm ved
  `ADMIN_POLICY_COMPLIANCE`. Begge er beskyttet med `BIND_DEVICE_ADMIN`.
  Sjekksummen i QR-koden er SHA-256 av signeringssertifikatet i base64url
  (`lNA0L5_kMZzWpcBPls6dhYRUb94SYzbcIIObKASsJ3A`), så den holder for alle
  versjoner signert med samme nøkkel. QR-biblioteket er
  `www/vendor/qrcode.min.js` (node-qrcode 1.5.4, MIT), pakket med esbuild.
- I testbygg tar `lasOpp` imot `testMs`, så selvlåsingen kan prøves uten å
  vente i 15 minutter. Utgivelsesbygg ser bort fra den.
- Testet på emulatoren (Android 14): låst ved start, Hjem og Oversikt gjør
  ingenting, opplåsing uten omstart av appen, Innstillinger, «Lås nå»,
  selvlåsing fra Innstillinger, omstart rett i appen låst, Chrome bak låsen,
  feil PIN avvist ved «Fjern lås», og riktig PIN fjerner enhetseieren.
  For 1.19.4 også: Hold åpen nektes mens låst, holder åpent etter
  opplåsing, overlever en omstart (starter rett i appen, ikke låst), og
  Lås nå låser igjen. Begge oppsett-spørsmålene går til `KioskOppsett`.
