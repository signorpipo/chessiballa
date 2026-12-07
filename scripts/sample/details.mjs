// Expanded-card details for the invented catalog, keyed by entry name (both Frastuono dates share one).
// Merged over each entry's own `details` by expand.mjs. Every DJ and performer name is made up.
// `gallery` lists extra images that gallery.mjs draws: "sala" (the room, landscape), "retro" (back of
// the flyer with the line-up), "interno" (inside a sauna, bar or cruising club, landscape).
// `card` overrides the catalog's ARCO flag: { name, note? }; name null = "members only", card not named.
// `ticket: true` gives a ticket link even when the night is only recurring (presale exists).
// `signup`: { status: "required" | "optional" | "no", url?: true, note? } (fake list page on example.org).
// `links`: [kind, handle] pairs, turned into fake example.org URLs (never real profiles).
// `lastEntry` ("HH:MM") and `organizer` (a collective or brand, never a person) as on DanceEvent.
// Left thin on purpose, to test the empty expanded card: Bar Sottovoce, Maglioni Brutti,
// Capodanno alla Serra, the long-title choir night.

export const DETAILS = {
  // ----- places -----
  "Vapore Sauna": {
    crowd: ["misto d'età", "turisti"],
    music: ["lounge"],
    dressCode: "asciugamano",
    notes:
      "Asciugamano e ciabatte inclusi. Il mercoledì ingresso ridotto under 30.",
    gallery: ["interno", "sala"],
    links: [["website", "vapore-sauna"]],
    lastEntry: "00:00",
  },
  "Sauna Nebbia": {
    crowd: ["over 40", "habitué"],
    dressCode: "asciugamano",
    notes: "Piccola: nel weekend dopo le 18 può esserci da aspettare.",
    gallery: ["interno"],
  },
  "Bagni Nord": {
    crowd: ["misto d'età"],
    music: ["lounge"],
    notes: "Parcheggio interno gratuito. Piscina chiusa il lunedì per pulizia.",
    gallery: ["interno", "sala"],
  },
  "Ferro Club": {
    crowd: ["fetish", "leather", "over 30"],
    music: ["dark electro"],
    dressCode: "leather gradito",
    notes: "Guardaroba obbligatorio, 2 €. Il martedì è naked.",
    gallery: ["interno"],
  },
  "La Tana": {
    crowd: ["misto", "habitué"],
    dressCode: "dipende dalla serata",
    notes:
      "Lun naked, mer underwear, ven mask. La domenica pomeriggio solo nudo.",
    gallery: ["interno"],
  },
  Lanterna: {
    crowd: ["giovani", "queer"],
    music: ["pop", "italiana"],
    notes: "Niente posti a sedere dentro, si sta in strada anche d'inverno.",
    gallery: ["interno", "sala"],
  },
  Mammut: {
    crowd: ["bear", "chaser", "over 35"],
    music: ["live", "pop"],
    notes: "Il giovedì concerto acustico alle 22.",
    gallery: ["interno"],
    links: [
      ["instagram", "mammutbar"],
      ["telegram", "mammutbar"],
    ],
  },
  "Bar Pettegolo": {
    crowd: ["queer", "misto"],
    music: ["pop"],
    performers: ["Lola Polenta"],
    notes: "Drag al bancone il venerdì dalle 22.",
  },

  // ----- weekly -----
  "Venerdì Sbagliato": {
    djs: ["DJ Cipria", "Teo Vinile"],
    performers: ["Tina Turbo"],
    crowd: ["queer", "giovani"],
    music: ["pop", "trash", "electro"],
    dressCode: "parrucca gradita",
    notes:
      "Due sale: pop nella grande, electro nella piccola. Ridotto con lista Telegram entro le 18.",
    gallery: ["retro", "sala"],
    ticket: true,
    signup: {
      status: "optional",
      url: true,
      note: "In lista Telegram entro le 18: ingresso ridotto.",
    },
    links: [
      ["instagram", "venerdisbagliato"],
      ["telegram", "venerdisbagliato"],
    ],
    organizer: "Collettivo Sbagliato",
  },
  LACCA: {
    djs: ["Marco Sette", "Gaia Tempesta"],
    crowd: ["gay", "lesbiche", "misto"],
    music: ["pop", "dance", "reggaeton"],
    dressCode: "nessuno",
    notes: "Gratis per i compleanni con documento. Guardaroba 3 €.",
    gallery: ["retro", "sala"],
    ticket: true,
    links: [
      ["instagram", "lacca.party"],
      ["website", "lacca"],
    ],
    organizer: "LACCA Crew",
  },
  Cornetto: {
    card: {
      name: "ARCI",
      note: "Il circolo accetta la domanda online fino al giovedì prima; la tessera si ritira all'ingresso.",
    },
    djs: ["Ruggine", "Nico Fumo"],
    crowd: ["after", "misto"],
    music: ["house", "tech house"],
    notes: "Cornetto offerto alle 7.",
    gallery: ["sala"],
  },
  "Binario Zero": {
    card: { name: null },
    djs: ["Sergio Cassetta"],
    crowd: ["over 35", "habitué"],
    music: ["commerciale", "anni 90"],
    notes: "Navetta gratuita da Sesto FS ogni mezz'ora fino alle 2.",
    gallery: ["sala"],
  },
  "Domenica Disperata": {
    card: { name: "Arcigay" },
    djs: ["Fede Sirena"],
    performers: ["Zia Margherita"],
    crowd: ["queer", "misto"],
    music: ["pop", "karaoke", "italiana"],
    notes: "Aperitivo dalle 19:30, karaoke alle 21, party dalle 22.",
    signup: {
      status: "optional",
      url: true,
      note: "In lista dal form: un drink incluso.",
    },
    gallery: ["retro"],
  },
  "Giovedì al Velluto": {
    djs: ["Davide Lume"],
    crowd: ["gay", "over 30"],
    music: ["house", "deep house"],
    dressCode: "elegante",
    notes: "Selezione all'ingresso. Tavoli solo su prenotazione.",
    signup: {
      status: "no",
      note: "Niente lista: si entra con la selezione alla porta.",
    },
  },
  Ombretto: {
    djs: ["Bassotto"],
    crowd: ["giovani"],
    music: ["pop"],
  },

  // ----- monthly and seasonal -----
  Miele: {
    djs: ["Orso Polare"],
    crowd: ["bear", "chaser"],
    music: ["pop", "disco"],
    notes: "Chi arriva in camicia a quadri entra a 8 €.",
    gallery: ["retro"],
  },
  "Notte Finlandese": {
    djs: ["Kappa Nove"],
    crowd: ["misto d'età"],
    music: ["ambient", "deep house"],
    dressCode: "naked",
    notes: "Tisane gratis in area relax.",
    lastEntry: "02:00",
    gallery: ["interno"],
  },
  Suola: {
    djs: ["Ruggine"],
    crowd: ["fetish", "sportswear"],
    music: ["dark electro", "techno"],
    dressCode: "sneakers e sportswear",
    notes: "Chi arriva senza dress code entra, ma paga 5 € in più.",
    gallery: ["retro"],
  },
  Scivolone: {
    djs: ["Teo Vinile"],
    crowd: ["queer", "giovani"],
    music: ["pop", "anni 2000"],
    notes: "All'aperto, si annulla con la pioggia. Pattini dal 36 al 47.",
    gallery: ["sala", "retro"],
  },

  // ----- specials -----
  PELO: {
    djs: ["Marco Sette", "Lady Brioche"],
    performers: ["Vera Pelle"],
    crowd: ["bear", "daddy"],
    music: ["pop", "dance"],
    dressCode: "nessuno",
    notes: "Dark room. Prevendita 20 € fino a venerdì.",
    gallery: ["retro", "sala"],
  },
  "Notte di Sant'Ambrogio": {
    crowd: ["misto"],
    dressCode: "nessuno",
    notes: "Apertura straordinaria.",
    lastEntry: "01:00",
  },
  "Festivo Naked": {
    crowd: ["misto d'età"],
    dressCode: "naked",
    notes: "Armadietti inclusi.",
  },
  "Merenda Disco": {
    card: { name: "AICS" },
    djs: ["Fede Sirena", "Sergio Cassetta"],
    crowd: ["misto", "over 30"],
    music: ["disco", "anni 80"],
    notes:
      "Torta fatta in casa fino a esaurimento. Bambini e cani ammessi fino alle 19.",
    gallery: ["retro"],
  },
  Frastuono: {
    card: { name: "ARCO o ARCI" },
    djs: ["Nico Fumo", "Ruggine", "Sirena Nera"],
    crowd: ["queer", "techno"],
    music: ["techno", "hard techno"],
    dressCode: "nero",
    notes: "Niente telefoni in pista, adesivo sulla fotocamera all'ingresso.",
    signup: {
      status: "required",
      url: true,
      note: "Iscrizione online entro il giorno prima, posti limitati.",
    },
    links: [["instagram", "frastuono.techno"]],
    organizer: "Collettivo Frastuono",
    gallery: ["sala", "retro"],
  },
  "Christmas Party": {
    crowd: ["misto"],
    dressCode: "cappello da Babbo Natale gradito",
    notes: "Solo uomini. Buffet fino a mezzanotte.",
  },
  "Santo Stefano in Sauna": {
    crowd: ["misto d'età"],
    dressCode: "asciugamano",
    notes: "Panettone e tisane in area relax.",
  },
  "Capodanno Sbagliato": {
    djs: ["DJ Cipria", "Teo Vinile"],
    performers: ["Tina Turbo", "Mina Vagante"],
    crowd: ["queer", "giovani"],
    music: ["pop", "trash"],
    dressCode: "glitter",
    notes:
      "Prezzo sale avvicinandosi alla data. Countdown con coriandoli alle 24.",
    gallery: ["retro", "sala"],
  },
  "Capodanno LACCA Open Bar": {
    djs: ["Marco Sette", "Gaia Tempesta"],
    crowd: ["gay", "lesbiche", "misto"],
    music: ["pop", "dance"],
    dressCode: "elegante",
    notes: "Buffet dalle 21 alle 23, open bar fino alle 3. Solo prevendita.",
    organizer: "LACCA Crew",
    gallery: ["retro"],
  },
  "Brunch dei Sopravvissuti": {
    djs: ["Davide Lume"],
    crowd: ["misto"],
    music: ["soul", "disco"],
    notes: "Brunch fino alle 16, poi solo DJ set.",
  },
  "La Befana Vien di Notte": {
    djs: ["Gaia Tempesta"],
    performers: ["Carla Strass", "Mina Vagante"],
    crowd: ["queer", "misto"],
    music: ["pop"],
    notes: "Show alle 23. Calza in regalo ai primi cento.",
    gallery: ["retro"],
  },
  "COLOSSO 10": {
    djs: ["Andrea Rovo", "DJ Torello", "Kappa Nove"],
    performers: ["go-go del Colosso"],
    crowd: ["gay", "muscle"],
    music: ["circuit", "house"],
    dressCode: "a torso nudo dopo le 2",
    notes: "Locale comunicato due giorni prima a chi ha il biglietto.",
    signup: {
      status: "required",
      url: true,
      note: "Registrazione online col nome del biglietto: senza, non si entra.",
    },
    links: [["website", "colosso"]],
    organizer: "Colosso Events",
    lastEntry: "02:30",
    gallery: ["retro", "sala"],
    ticket: true,
  },
};
