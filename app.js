// ---------- Hent inn verktøyene vi bruker ----------
const express = require("express")            // selve nettserveren
require("dotenv").config();                   // leser .env (hemmelige verdier som SECRET_KEY)
const crypto = require("crypto");             // trygg tilfeldighet, brukes til å trekke vinner
const mongoose = require("mongoose");         // snakker med MongoDB
const jwt = require("jsonwebtoken")           // lager og sjekker innloggings-"nøkler"
const cookieparser = require("cookie-parser") // leser cookies fra nettleseren
const nodemailer = require("nodemailer")      // sending av e-post (brukes ikke ennå)


const sporsmal = require("./data/Questions"); // listen med de 24 spørsmålene
const User = require("./models/User")         // modell: brukere (e-post og rolle)
const Svar = require("./models/Svar")         // modell: innsendte svar
const Vinner = require("./models/Vinner")     // modell: vinner per luke


// ---------- Oppsett av serveren ----------
const app = express();                        // lager selve appen

mongoose.connect(process.env.MONGODB_URI);    // kobler til databasen (adressen står i .env)

app.set("view engine", "ejs");                // sider lages av EJS-malene i mappen views/

app.use(express.static("public"));            // gjør filene i public/ (CSS osv.) tilgjengelige
app.use(express.urlencoded({ extended: true })); // gjør at vi kan lese data fra skjemaer (req.body)
app.use(cookieparser());                      // gjør at vi kan lese cookies (req.cookies)


// ---------- Hjelpefunksjoner ----------

// Finner hvilken dag det er i dag (etter norsk tid)
function currentDay() {
    // FAKE_DAY i .env overstyrer datoen, brukes til testing
    if (process.env.FAKE_DAY) return Number(process.env.FAKE_DAY);

    // Henter dagen i måneden etter tidssonen Europe/Oslo
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Oslo",
      day: "numeric",
    }).formatToParts(new Date());

    const day = Number(parts.find((p) => p.type === "day").value);

    // Dag 1-24 gir dagen, alt over 24 gir 0
    return day <= 24 ? day : 0;
  }

// Finner brukeren som er logget inn (eller null hvis ingen er det)
async function hentBruker(req) {
  const token = req.cookies.jwt;              // henter innloggings-cookien
  if (!token) return null;                    // ingen cookie = ikke logget inn

  try {
    // verify sjekker at cookien er signert med SECRET_KEY og ikke er utløpt
    const data = jwt.verify(token, process.env.SECRET_KEY);
    return await User.findById(data.userId);  // henter brukeren fra databasen
  } catch (err) {
    return null;                              // falsk eller utløpt cookie = ikke logget inn
  }
}

// Vakt som settes foran alle admin-ruter
async function krevAdmin(req, res, next) {
  const user = await hentBruker(req);
  if (!user) return res.redirect("/login");           // ikke innlogget: send til login
  if (user.role !== "admin") return res.redirect("/"); // ikke admin: send til forsiden

  req.admin = user;                           // husker hvem admin er
  next();                                     // slipper videre til selve ruten
}

// Sjekker at en verdi er et helt tall fra 1 til 24, ellers gir den null
function gyldigDag(verdi) {
  const dag = Number(verdi);
  return Number.isInteger(dag) && dag >= 1 && dag <= 24 ? dag : null;
}


// ---------- Vanlige sider ----------

// Forsiden: viser kalenderen
app.get('/', (req, res) => {
  res.render('index');
});

// Viser innloggingsskjemaet
app.get('/login', (req, res) => {
  res.render('login');
});

// Tar imot innloggingen når skjemaet sendes
app.post("/login", async (req, res) => {
  const { email } = req.body;                 // henter e-posten fra skjemaet

  // Finner brukeren med denne e-posten, eller oppretter en ny hvis den ikke finnes
  // Samme e-post gir alltid samme bruker (ingen duplikater)
  const user = await User.findOneAndUpdate(
    { email },
    { $setOnInsert: { email } },
    { upsert: true, returnDocument: "after" }
  );

  // Lager en signert "nøkkel" med bruker-ID-en som varer i 30 dager
  const jwtToken = jwt.sign({ "userId": user._id }, process.env.SECRET_KEY, {
    expiresIn: "30d"
  })

  // Legger nøkkelen i en cookie i nettleseren
  res.cookie("jwt", jwtToken, {
    httpOnly: true,                           // JavaScript på siden kan ikke lese cookien
    sameSite: "lax",                          // andre nettsider kan ikke sende den med
    maxAge: 30 * 24 * 60 * 60 * 1000          // 30 dager i millisekunder
  });

  // Sender brukeren videre (elever blir sendt til forsiden av krevAdmin)
  res.redirect("/admin");
})


// ---------- Luker ----------

// Gjør om en YouTube-lenke til en adresse som kan vises i en <iframe>
function youtubeEmbed(url) {
  try {
    const id = new URL(url).searchParams.get("v");   // henter video-ID-en fra lenken
    if (id && /^[\w-]{11}$/.test(id)) {              // sjekker at ID-en har riktig format
      return `https://www.youtube-nocookie.com/embed/${id}`;
    }
  } catch (err) {
    // lenken var ugyldig, vi gjør ingenting
  }
  return null;
}

// Viser én luke. :id er tallet i adressen, for eksempel /luke/13
app.get('/luke/:id', (req, res) => {
  const id = Number(req.params.id);                  // gjør tallet i adressen om til et tall
  const spm = sporsmal.find((s) => s.id === id);     // finner spørsmålet som hører til luken

  // Finnes ikke luken, viser vi en 404-feil
  if (!spm) {
    return res.status(404).send("Fant ikke luken");
  }

  // Sender bare det siden trenger til luke.ejs. Fasiten (correct_answer) sendes IKKE.
  res.render('luke', {
    id: id,
    type: spm.type,                                  // flervalg, åpent eller video
    sporsmal: spm.question,
    alternativer: spm.options || [],                 // svaralternativer (tom liste hvis ingen)
    videoUrl: spm.type === "video" ? youtubeEmbed(spm.video_url) : null
  });
});

// Tar imot svaret fra skjemaet på lukesiden
app.post("/luke/:id/svar", async (req, res) => {
  const id = gyldigDag(req.params.id);
  // Stopper hvis luken ikke finnes
  if (!id || !sporsmal.find((s) => s.id === id)) {
    return res.status(404).send("Fant ikke luken");
  }

  // Du må være innlogget for å svare
  const user = await hentBruker(req);
  if (!user) return res.redirect("/login");

  // Henter svaret fra skjemaet og fjerner mellomrom i endene
  const tekst = String(req.body.svar || "").trim();
  // Tomt eller for langt svar lagres ikke, brukeren sendes tilbake til luken
  if (!tekst || tekst.length > 1000) return res.redirect("/luke/" + id);

  let alleredeSvart = false;
  try {
    // Lagrer svaret i databasen, koblet til brukeren og luken
    await Svar.create({ user: user._id, luke: id, svar: tekst });
  } catch (err) {
    if (err.code === 11000) {
      // Databasen tillater bare ett svar per bruker per luke
      alleredeSvart = true;
    } else {
      throw err;                                     // andre feil sendes videre
    }
  }

  // Viser "takk" eller "du har allerede svart"
  res.render("takk", { id: id, alleredeSvart: alleredeSvart });
});


// ---------- Admin (alle rutene er beskyttet av krevAdmin) ----------

// Viser adminsiden for én luke
app.get("/admin", krevAdmin, async (req, res) => {
  // Standard: dagens luke i desember, ellers luke 1
  const naa = new Date();
  let dag = naa.getMonth() === 11 ? Math.min(naa.getDate(), 24) : 1;

  // Hvis admin har valgt en luke (/admin?dag=13), bruker vi den i stedet
  const valgt = gyldigDag(req.query.dag);
  if (valgt) dag = valgt;

  const spm = sporsmal.find((s) => s.id === dag);    // spørsmålet og fasiten til luken
  // Henter svarene på luken, sortert etter tidspunkt. populate("user") bytter
  // ut bruker-ID-en med selve brukeren, så vi kan vise e-posten
  const svar = await Svar.find({ luke: dag }).populate("user").sort({ tidspunkt: 1 });
  const vinner = await Vinner.findOne({ luke: dag }).populate("user"); // vinneren (hvis trukket)
  const users = await User.find();                   // alle brukere

  // Sender alt til admin.ejs
  res.render("admin", {
    admin: req.admin,
    users: users,
    dag: dag,
    spm: spm,
    svar: svar,
    antallRiktige: svar.filter((s) => s.status === "riktig").length, // teller de som er riktige
    vinner: vinner
  });
});

// Admin velger om et svar er riktig eller feil
app.post("/admin/svar/:id/status", krevAdmin, async (req, res) => {
  const status = req.body.status;                    // "riktig" eller "feil" fra knappen
  const dag = gyldigDag(req.body.dag) || 1;          // hvilken luke vi var på

  // Bare gyldige verdier og gyldig ID slipper gjennom
  if (["riktig", "feil"].includes(status) && mongoose.isValidObjectId(req.params.id)) {
    // Oppdaterer statusen på svaret
    const svar = await Svar.findByIdAndUpdate(req.params.id, { status: status }, { returnDocument: "after" });

    // Hvis vinneren får svaret sitt endret til feil, er hen ikke lenger vinner
    if (svar && status === "feil") {
      await Vinner.deleteOne({ luke: svar.luke, user: svar.user });
    }
  }

  // Sender admin tilbake til samme luke
  res.redirect("/admin?dag=" + dag);
});

// Admin trekker en tilfeldig vinner blant de som svarte riktig
app.post("/admin/trekk", krevAdmin, async (req, res) => {
  const dag = gyldigDag(req.body.dag);
  if (!dag) return res.redirect("/admin");

  // Henter alle svar på luken som er markert som riktige
  const riktige = await Svar.find({ luke: dag, status: "riktig" });

  if (riktige.length > 0) {
    // Velger ett svar helt tilfeldig
    const valgt = riktige[crypto.randomInt(riktige.length)];
    // Lagrer vinneren. upsert betyr at en gammel vinner erstattes ved ny trekning
    await Vinner.findOneAndUpdate(
      { luke: dag },
      { luke: dag, user: valgt.user, tidspunkt: new Date() },
      { upsert: true }
    );
  }

  // Sender admin tilbake til samme luke
  res.redirect("/admin?dag=" + dag);
});


// ---------- Start serveren ----------
// Denne delen manglet i filen du sendte. Uten den starter ikke serveren.
app.listen(process.env.PORT, () => {
  console.log(`listening on port http://localhost:${process.env.PORT}`);
});