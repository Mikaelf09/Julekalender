# Julekalender 2026

Digital julekalender for skolen, laget som tverrfaglig prosjekt. Elevene logger inn med skolekontoen, åpner dagens luke og svarer på et spørsmål, en gåte eller en video. Lærere bruker et eget adminområde til å rette svar og trekke en vinner hver dag.

## Innhold

1. [Funksjonalitet](#funksjonalitet)
2. [Teknologier](#teknologier)
3. [Mappestruktur](#mappestruktur)
4. [Installasjon](#installasjon)
5. [Konfigurasjon](#konfigurasjon)
6. [Database](#database)
7. [Oppstart](#oppstart)
8. [Utrulling på Linux-server](#utrulling-på-linux-server)
9. [Brukerveiledning](#brukerveiledning)
10. [Feilsøking](#feilsøking)
11. [Sikkerhet og personvern](#sikkerhet-og-personvern)
12. [Videre utvikling](#videre-utvikling)

## Funksjonalitet

**For elever**

- Oversikt over alle 24 luker, i rød og grønn julestil, tilpasset mobil og pc.
- Luker fram i tid er låst. Dagens luke er markert, og man kan bare svare på dagens luke.
- Hver luke har et spørsmål. Det finnes tre typer: flervalg, åpent spørsmål og video med spørsmål.
- Innlogging med skolekonto (e-post som slutter på `@afk.no`). Det brukes ikke passord.
- Tydelig tilbakemelding etter innsendt svar, og man kan bare svare én gang per luke.

**For administratorer**

- Eget adminområde på `/admin`, bare tilgjengelig for brukere med rollen `admin`.
- Velg luke og se spørsmålet med fasit, og hvem som har svart hva.
- Marker hvert svar som riktig eller feil.
- Trekk en tilfeldig vinner blant de som har svart riktig. Vinneren kan trekkes på nytt.
- Oversikt over hvem som har svart på valgt luke.

**Universell utforming**

- Status vises med symbol og tekst (✓ Riktig, ✗ Feil), ikke bare farge, siden rød og grønn er vanskelig å skille for mange.
- Synlig fokusramme for tastaturbrukere, god kontrast, og riktige `label`, `fieldset` og `aria-label` i skjemaer og lenker.

## Teknologier

| Del | Teknologi |
|---|---|
| Server | Node.js og Express 5 |
| Maler | EJS |
| Database | MongoDB med Mongoose |
| Innlogging | JSON Web Token (JWT) i `httpOnly`-cookie, `cookie-parser` |
| Utseende | HTML og CSS (ingen rammeverk) |
| Versjonskontroll | Git og GitHub |
| Drift | Linux-server, pm2 |

## Mappestruktur

```
Julekalender/
├── app.js              Serveren: ruter og innlogging
├── seed.js             Eget script (se Database)
├── data/
│   └── Questions.js    De 24 spørsmålene og fasit
├── models/
│   ├── User.js         Brukere
│   ├── Svar.js         Innsendte svar
│   └── Vinner.js       Vinner per luke
├── views/
│   ├── index.ejs       Kalenderen
│   ├── luke.ejs        Lukesiden (samme side for alle luker)
│   ├── last.ejs        Siden for låste luker
│   ├── takk.ejs        Tilbakemelding etter svar
│   ├── login.ejs       Innlogging
│   ├── admin.ejs       Adminområdet
│   └── partials/       head.ejs og nav.ejs (delt på alle sider)
├── public/
│   └── css/main.css    Alt utseende
├── .env                Hemmeligheter (ligger IKKE på GitHub)
└── package.json
```

## Installasjon

Du trenger [Node.js](https://nodejs.org) (LTS), Git og en MongoDB-database som kjører lokalt eller på serveren.

```bash
git clone https://github.com/Mikaelf09/Julekalender.git
cd Julekalender
npm install
```

Lag deretter filen `.env` (se neste avsnitt).

## Konfigurasjon

Opprett filen `.env` i prosjektmappen. Denne filen skal **aldri** legges på GitHub. Sjekk at `.env` står i `.gitignore`.

```
PORT=3000
MONGODB_URI=mongodb://127.0.0.1:27017/Julekalender
SECRET_KEY=bytt-meg-til-en-lang-tilfeldig-streng
```

| Variabel | Forklaring |
|---|---|
| `PORT` | Porten nettsiden kjører på |
| `MONGODB_URI` | Adressen til MongoDB, inkludert databasenavn |
| `SECRET_KEY` | Hemmelig nøkkel som signerer innloggingscookien. Må være lang og tilfeldig |
| `FAKE_DAY` | Valgfri. Kun for testing: `FAKE_DAY=13` får siden til å tro at det er 13. desember. La stå tom eller fjern linjen i produksjon |
| `KALENDER_AAR` | Valgfri. Året kalenderen gjelder (standard 2026) |

Lag en god `SECRET_KEY` med denne kommandoen:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Hvilken dag det er regnes ut på serveren, etter norsk tid (Europe/Oslo). Brukerne kan derfor ikke åpne luker fram i tid ved å endre klokken på sin egen maskin.

## Database

MongoDB lagrer data i tre samlinger. Mongoose gir samlingene navn i flertall.

**`users`** (modell `User`)

| Felt | Beskrivelse |
|---|---|
| `email` | Skolemailen |
| `role` | `elev` (standard) eller `admin` |

**`svars`** (modell `Svar`)

| Felt | Beskrivelse |
|---|---|
| `user` | Referanse til brukeren som svarte |
| `luke` | Lukenummer, 1 til 24 |
| `svar` | Svarteksten (maks 1000 tegn) |
| `status` | `ubehandlet` (standard), `riktig` eller `feil` |
| `tidspunkt` | Når svaret ble sendt |

Det er en unik indeks på `user` og `luke`, så én bruker kan bare svare én gang per luke.

**`vinners`** (modell `Vinner`)

| Felt | Beskrivelse |
|---|---|
| `luke` | Lukenummer (unik, én vinner per luke) |
| `user` | Referanse til vinneren |
| `tidspunkt` | Når vinneren ble trukket |

**Relasjoner:** én bruker har mange svar, én luke har mange svar, og én luke har maks én vinner.

**Spørsmålene** ligger i filen `data/Questions.js`, ikke i databasen. Hvert spørsmål har `id` (lukenummer), `type` (`multiple_choice`, `open` eller `video`), `question`, eventuelt `options` og `video_url`, og `correct_answer`. Fasiten sendes aldri til nettleseren, den vises bare i adminområdet.

`seed.js` er et eget script som kopierer spørsmålene til samlingen `quizzes` i databasen. Nettsiden bruker ikke den samlingen ennå.

## Oppstart

I utviklingsmiljøet:

```bash
npx nodemon app.js
```

`nodemon` starter serveren på nytt hver gang du lagrer en fil. Du kan også bruke `node app.js`. Terminalen skriver da `listening on port http://localhost:3000`. Åpne adressen i nettleseren.

For å teste luker i november kan du sette `FAKE_DAY=13` i `.env` og starte serveren på nytt.

### Slik blir en bruker administrator

Alle nye brukere får rollen `elev`. Logg inn én gang, og endre så rollen i databasen. I MongoDB Compass åpner du samlingen `users`, redigerer dokumentet ditt og endrer `role` til `"admin"`. Eller i `mongosh`:

```js
db.users.updateOne({ email: "navn@afk.no" }, { $set: { role: "admin" } })
```

Rollen leses fra databasen hver gang, så endringen gjelder med en gang.

## Utrulling på Linux-server

Eksemplet bruker Ubuntu på en virtuell maskin (Proxmox). Bytt ut tekst i `<...>` med egne verdier.

**1. Programvare**

```bash
sudo apt update && sudo apt install -y git curl
# Installer Node.js (LTS) og MongoDB etter de offisielle veiledningene
sudo npm install -g pm2
sudo timedatectl set-timezone Europe/Oslo
```

**2. Mappe og rettigheter**

```bash
sudo mkdir -p /var/www/julekalender
sudo chown -R $USER:www-data /var/www/julekalender
cd /var/www/julekalender
```

**3. Hent koden og installer**

```bash
git clone https://github.com/Mikaelf09/Julekalender.git .
npm install --omit=dev
```

**4. Sett opp `.env`**

```bash
nano .env          # fyll inn PORT, MONGODB_URI og SECRET_KEY
chmod 600 .env     # bare eieren kan lese filen
```

**5. Start med pm2**

```bash
pm2 start app.js --name julekalender
pm2 save
pm2 startup        # kjør kommandoen den skriver ut, så starter appen ved omstart
```

Nyttige pm2-kommandoer: `pm2 status`, `pm2 logs julekalender`, `pm2 restart julekalender`.

**6. Oppdatere nettsiden senere**

```bash
cd /var/www/julekalender
git pull
npm install --omit=dev
pm2 restart julekalender
```

**Tilgang og brukere på serveren**

- Utvikler og lærere logger inn med SSH-nøkler (`~/.ssh/authorized_keys`). Passordinnlogging bør være slått av.
- Appen bør kjøre som en vanlig bruker, ikke som `root`.
- MongoDB skal bare lytte på `127.0.0.1`, slik at databasen ikke er åpen mot nettverket.
- Åpne bare nødvendige porter i brannmuren (SSH og nettsiden).
- Dokumenter brukere, roller, IP-plan og VM-spesifikasjoner i egen dokumentasjon: `<lenke til dokumentasjonen>`.

## Brukerveiledning

**Elever**

1. Gå til nettsiden og trykk **Logg inn**. Skriv skolemailen din (`navn@afk.no`).
2. På forsiden er dagens luke markert med gul ramme og «I dag». Luker med 🔒 er låst til datoen kommer.
3. Trykk på dagens luke, les spørsmålet (og se videoen hvis det er en), og velg eller skriv svaret ditt.
4. Trykk **Send inn svar**. Du kan bare svare én gang per luke.
5. Tidligere luker kan åpnes, men man kan ikke lenger svare på dem.

**Administratorer**

1. Logg inn med en bruker som har rollen `admin`, og gå til **Admin** i menyen.
2. Velg luke i listen øverst og trykk **Vis luke**. Spørsmålet og riktig svar vises.
3. I tabellen over svar trykker du **✓ Riktig** eller **✗ Feil** for hvert svar.
4. I panelet **Trekk vinner** trykker du på knappen. Vinneren trekkes blant de som har fått ✓ Riktig. Knappen er avslått til minst ett svar er riktig.
5. Vil du trekke på nytt, trykker du **Trekk på nytt** og bekrefter.

Hvis du endrer et svar til **Feil** hos en som allerede er trukket som vinner, fjernes vinneren.

## Feilsøking

| Problem | Mulig årsak og løsning |
|---|---|
| Siden svarer ikke | Sjekk at serveren kjører: `pm2 status`. Se feil i `pm2 logs julekalender` |
| `EADDRINUSE` ved oppstart | En gammel server bruker porten. Stopp den (`lsof -ti :3000 \| xargs kill`) og start på nytt |
| `Cannot find module` | Kjør `npm install` |
| Kan ikke koble til MongoDB | Sjekk at MongoDB kjører (`sudo systemctl status mongod`) og at `MONGODB_URI` er riktig |
| `Cannot GET /luke` | Lenken mangler lukenummer. Riktig adresse er `/luke/13` |
| `id is not defined` eller liknende i en EJS-fil | Ruten sender ikke med dataen siden trenger, eller en gammel server kjører. Start serveren på nytt |
| Luken er låst, men jeg vil teste | Sett `FAKE_DAY` i `.env` og start på nytt. Fjern den igjen i produksjon |
| Kommer ikke inn på `/admin` | Brukeren har ikke rollen `admin`. Endre `role` i databasen |
| Innlogging virker ikke | Sjekk at `SECRET_KEY` finnes i `.env`, og at nettleseren tillater cookies |

**Hvor henvender jeg meg?** Besøkende som får problemer med nettsiden kan kontakte `<kontaktperson / e-post>`. Drift og server: `<IT-ansvarlig>`.

## Sikkerhet og personvern

- `.env` og hemmeligheter ligger aldri på GitHub.
- Innloggingscookien er signert og `httpOnly` (JavaScript kan ikke lese den) med `sameSite: lax`. Falske eller utløpte cookies avvises (`jwt.verify`).
- Alle admin-ruter sjekker rollen på serveren, ikke bare i menyen.
- Rollen leses fra databasen på hver forespørsel, så fjernet admin-tilgang gjelder med en gang.
- Fasit (`correct_answer`) sendes aldri til elevenes nettleser.
- EJS gjør all tekst fra brukere og database trygg (`<%= %>`), slik at ingen kan sette inn skadelig kode.
- Dagens dato regnes ut på serveren, så luker kan ikke åpnes ved å endre klokken lokalt.
- Personvern: løsningen lagrer bare e-postadresse, svar og rolle. Slett brukere og svar når kalenderen er over. Hele e-postadresser bør ikke vises offentlig, for eksempel som vinnernavn.

**Kjent begrensning:** innloggingen sjekker foreløpig ikke at e-posten faktisk tilhører personen, og krever ikke `@afk.no` på serveren (bare i skjemaet). Se videre utvikling.

## Videre utvikling

- **Bekreft e-posten ved innlogging**, for eksempel med en innloggingslenke på e-post (`nodemailer` og `jsonwebtoken` er allerede installert), og krev `@afk.no` på serveren.
- Vis vinnerens navn (eller brukernavn før `@`) på tidligere luker i kalenderen.
- Flytt spørsmålene fra `data/Questions.js` til databasen, og la admin redigere spørsmål og innhold.
- Søk og filter blant svar i adminområdet.
- Gi admin mulighet til å rette svar automatisk mot fasit.
- Opplasting av bilder og video i adminområdet.
- Flere admin-roller, og et enkelt CSRF-token på skjemaer.
- Automatiske tester og HTTPS med nginx og Let's Encrypt.

## Lisens

Se filen `LICENSE`.
