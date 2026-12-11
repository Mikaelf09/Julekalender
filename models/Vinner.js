// Henter mongoose, som brukes til å beskrive og snakke med MongoDB
const mongoose = require("mongoose");

// Et schema er en "oppskrift" som sier hvordan en vinner skal se ut i databasen
const vinnerSchema = new mongoose.Schema({

    // Hvilken luke vinneren gjelder. Må være et tall fra 1 til 24
    // unique: true betyr at hver luke bare kan ha én vinner i databasen
    // required: true betyr at feltet må være med, ellers nektes lagringen
    luke: { type: Number, required: true, unique: true, min: 1, max: 24 },

    // Hvem som vant. Her lagres bare ID-en til brukeren (fra users-samlingen)
    // ref: "User" sier at ID-en peker på en bruker, så vi kan hente hele brukeren med populate("user")
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },

    // Når vinneren ble trukket. Date.now fyller inn tidspunktet automatisk
    tidspunkt: { type: Date, default: Date.now }
});

// Lager modellen "Vinner" av oppskriften og gjør den tilgjengelig for resten av prosjektet
// MongoDB lagrer vinnerne i samlingen "vinners" (Mongoose lager navnet automatisk i flertall)
module.exports = mongoose.model("Vinner", vinnerSchema);