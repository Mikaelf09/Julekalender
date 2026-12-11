// Henter mongoose, som brukes til å beskrive og snakke med MongoDB
const mongoose = require("mongoose");

// Et schema er en "oppskrift" som sier hvordan ett svar skal se ut i databasen
const svarSchema = new mongoose.Schema({

    // Hvem som har svart. Her lagres bare ID-en til brukeren (fra users-samlingen)
    // ref: "User" sier at ID-en peker på en bruker, så jeg kan hente hele brukeren med populate("user")
    // required: true betyr at feltet må være med, ellers nektes lagringen
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },

    // Hvilken luke svaret gjelder. Må være et tall fra 1 til 24
    luke: { type: Number, required: true, min: 1, max: 24 },

    // Selve svarteksten
    // trim fjerner mellomrom i endene, maxlength stopper svar på over 1000 tegn
    svar: { type: String, required: true, trim: true, maxlength: 1000 },

    // Om svaret er rettet. Bare tre verdier er lov (enum)
    status: {
        type: String,
        enum: ["ubehandlet", "riktig", "feil"],
        default: "ubehandlet"            // nye svar starter som "ubehandlet" til admin har rettet dem
    },

    // Når svaret ble sendt inn. Date.now fyller inn tidspunktet automatisk
    tidspunkt: { type: Date, default: Date.now }
});

// Lager en regel i databasen: kombinasjonen av bruker og luke må være unik
// Det betyr at én bruker bare kan svare én gang per luke
// Prøver noen å svare to ganger, gir databasen feilkoden 11000 (som app.js fanger opp)
svarSchema.index({ user: 1, luke: 1 }, { unique: true });

// Lager modellen "Svar" av oppskriften og gjør den tilgjengelig for resten av prosjektet
// MongoDB lagrer svarene i samlingen "svars" (Mongoose lager navnet automatisk i flertall)
module.exports = mongoose.model("Svar", svarSchema);