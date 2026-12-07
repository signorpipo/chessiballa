// Invented but plausible Milan queer nightlife, inspired by the hand-collected real run.
// Every name and address here is made up: streets too, so nobody walks to a real door
// for a fake night (real towns are fine). Three layers:
//   places   - venues with regular hours (saunas, cruising clubs, bars): shown without a date
//   series   - recurring nights (weekly, monthly, or only for a season)
//   specials - one-off dated nights (holidays, birthdays, touring parties)
// `image` is a key for a flyer we will generate later; null means "no image" on purpose.

export const WINDOW = { start: "2026-12-03", end: "2027-02-03" };

// Days the weekly series skip (holiday closures).
export const CLOSED = ["2026-12-24", "2026-12-25", "2026-12-31", "2027-01-01"];

export const venues = {
  fossa: {
    venue: "La Fossa",
    address: "Via delle Chiuse 112, Milano",
    town: "Milano",
  },
  officina: {
    venue: "Officina Nove",
    address: "Via dei Torni 9, Milano",
    town: "Milano",
  },
  serra: {
    venue: "La Serra",
    address: "Via dei Glicini Storti 30, Milano",
    town: "Milano",
  },
  circoloLuppolo: {
    venue: "Circolo Luppolo",
    address: "Via del Luppolo 9, Milano",
    town: "Milano",
  },
  velluto: {
    venue: "Velluto",
    address: "Via delle Tende Rosse 51, Milano",
    town: "Milano",
  },
  binario: {
    venue: "Binario Zero",
    address: "Viale dei Binari Morti 145, Sesto San Giovanni",
    town: "Sesto San Giovanni",
  },
  capannone: {
    venue: "Capannone 7",
    address: "Via dei Capannoni 7, Corsico",
    town: "Corsico",
  },
  lanterna: {
    venue: "Lanterna",
    address: "Via delle Lanterne 31, Milano",
    town: "Milano",
  },
  ghiaccio: {
    venue: "Ghiacciaia Isola",
    address: "Via del Ghiaccio 18, Milano",
    town: "Milano",
  },
  mammut: {
    venue: "Mammut",
    address: "Viale dei Mammut 240, Milano",
    town: "Milano",
  },
  ferro: {
    venue: "Ferro Club",
    address: "Via delle Catene 12, Milano",
    town: "Milano",
  },
  tana: {
    venue: "La Tana",
    address: "Via della Tana 4, Milano",
    town: "Milano",
  },
  vapore: {
    venue: "Vapore Sauna",
    address: "Via dei Vapori 70, Milano",
    town: "Milano",
  },
  nebbia: {
    venue: "Sauna Nebbia",
    address: "Via della Nebbia 21, Milano",
    town: "Milano",
  },
  bagniNord: {
    venue: "Bagni Nord",
    address: "Via delle Piscine 190, Cinisello Balsamo",
    town: "Cinisello Balsamo",
  },
};

const S = (o) => o; // marks a series, for readability
const X = (o) => o; // marks a special

export const places = [
  {
    kind: "sauna",
    at: "vapore",
    name: "Vapore Sauna",
    openingHours: "Tutti i giorni 13-01, ven-sab fino alle 06",
    price: "20 €, 14 € under 26",
    arco: true,
    description:
      "Sauna gay su due piani: finlandese, bagno turco, idromassaggio e una piccola area relax con bar.",
    image: "sauna-vapore",
    certainty: "recurring",
    details: {
      crowd: ["misto d'età"],
      notes: "Asciugamano e ciabatte inclusi.",
    },
  },
  {
    kind: "sauna",
    at: "nebbia",
    name: "Sauna Nebbia",
    openingHours: "Lun-dom 12-24",
    price: "18 €",
    arco: true,
    description:
      "Sauna piccola e tranquilla vicino alla Centrale, frequentata soprattutto nel pomeriggio.",
    image: null,
    certainty: "recurring",
  },
  {
    kind: "sauna",
    at: "bagniNord",
    name: "Bagni Nord",
    openingHours: "Mer-dom 14-02",
    price: "22 €",
    arco: true,
    description:
      "Grande sauna appena fuori Milano, con piscina e giardino d'inverno. Comoda in macchina.",
    image: "sauna-bagni-nord",
    certainty: "unverified",
    certaintyNote: "Orari presi da una guida vecchia, da ricontrollare.",
  },
  {
    kind: "cruising",
    at: "ferro",
    name: "Ferro Club",
    openingHours: "Mar-dom 21-04",
    price: "12 € con drink",
    arco: true,
    description:
      "Cruising club leather e fetish: labirinto, cabine e una sala bar. Il martedì è naked.",
    image: "cruising-ferro",
    certainty: "recurring",
    details: { dressCode: "leather gradito", crowd: ["fetish", "leather"] },
  },
  {
    kind: "cruising",
    at: "tana",
    name: "La Tana",
    openingHours: "Tutti i giorni 21-03, dom 15-22",
    price: "10-15 €",
    arco: true,
    description:
      "Cruising club con serate a tema quasi ogni sera: naked, underwear, mask. La domenica pomeriggio è solo nudo.",
    image: null,
    certainty: "recurring",
  },
  {
    kind: "bar",
    at: "lanterna",
    name: "Lanterna",
    openingHours: "Mar-dom 18-02",
    price: null,
    arco: false,
    description:
      "Bar gay di Porta Venezia, piccolo e sempre pieno. D'estate si beve in strada.",
    image: "bar-lanterna",
    certainty: "recurring",
    details: { music: ["pop"] },
  },
  {
    kind: "bar",
    at: "mammut",
    name: "Mammut",
    openingHours: "Gio-sab 21-03",
    price: null,
    arco: true,
    description:
      "Bar bear con musica dal vivo il giovedì e una piccola pista il sabato.",
    image: "bar-mammut",
    certainty: "recurring",
    details: { crowd: ["bear"] },
  },
  {
    kind: "bar",
    name: "Bar Pettegolo",
    venue: "Bar Pettegolo",
    address: "Via dei Pettegolezzi 9, Milano",
    town: "Milano",
    openingHours: "Tutti i giorni 18-01",
    price: null,
    arco: false,
    description: "Cocktail bar queer con drag queen al bancone il venerdì.",
    image: null,
    certainty: "recurring",
  },
  {
    kind: "bar",
    name: "Bar Sottovoce",
    venue: "Bar Sottovoce",
    address: "Via del Sottovoce 40, Milano",
    town: "Milano",
    openingHours: null,
    price: null,
    arco: false,
    description:
      "Bar storico della zona, segnalato su una guida ma senza sito: orari non noti.",
    image: null,
    certainty: "unverified",
    certaintyNote: "Nessuna fonte recente: potrebbe essere chiuso.",
  },
];

export const series = [
  // Weekly, all season
  S({
    name: "Venerdì Sbagliato",
    at: "fossa",
    dow: 5,
    time: "23:30",
    end: "05:00",
    price: "15-20 € con drink",
    arco: false,
    description:
      "Pop, trash ed electro su due piste, parrucche gradite. Ogni venerdì un tema diverso.",
    image: "flyer-venerdi-sbagliato",
    certainty: "recurring",
    details: {
      crowd: ["queer", "giovani"],
      music: ["pop", "trash", "electro"],
      djs: ["DJ Cipria"],
      notes: "Due sale.",
    },
    themes: {
      "2026-12-04": "Angeli Caduti",
      "2026-12-11": "Vent'anni di Trash",
      "2026-12-18": "Natale in Ritardo",
    },
  }),
  S({
    name: "LACCA",
    at: "officina",
    dow: 6,
    time: "23:45",
    end: "05:00",
    price: "20 € con drink",
    arco: false,
    description:
      "Sabato notte pop e dance per gay, lesbiche e amici. Pista piena dalle una.",
    image: "flyer-lacca",
    certainty: "recurring",
    details: {
      music: ["pop", "dance"],
      crowd: ["gay", "lesbiche", "misto"],
      djs: ["Marco Sette"],
    },
  }),
  S({
    name: "Cornetto",
    at: "circoloLuppolo",
    dow: 6,
    time: "23:55",
    end: "09:00",
    nextDay: true,
    price: "15 €",
    arco: null,
    description:
      "L'after del sabato: si entra a mezzanotte, si esce col sole e si fa colazione al bar sotto. House e tech house.",
    image: "flyer-cornetto",
    certainty: "recurring",
    details: {
      music: ["house", "tech house"],
      notes: "Cornetto offerto alle 7.",
    },
  }),
  S({
    name: "Binario Zero",
    at: "binario",
    dow: 6,
    time: "23:00",
    end: "05:00",
    price: "12 € con drink",
    arco: true,
    description:
      "Discoteca gay storica di Sesto, pubblico adulto e musica commerciale.",
    image: null,
    certainty: "recurring",
    details: { crowd: ["over 35"], music: ["commerciale", "anni 90"] },
  }),
  S({
    name: "Domenica Disperata",
    at: "serra",
    dow: 0,
    time: "19:30",
    end: "02:00",
    price: "gratis, primo drink 10 €",
    arco: false,
    description:
      "Aperitivo, karaoke e poi pista: la domenica sera LGBTQ+ alla Serra.",
    image: "flyer-domenica-disperata",
    certainty: "recurring",
    details: {
      music: ["pop", "karaoke"],
      notes: "Aperitivo dalle 19:30, party dalle 22.",
    },
  }),
  S({
    name: "Giovedì al Velluto",
    at: "velluto",
    dow: 4,
    time: "23:30",
    end: "03:00",
    price: null,
    arco: false,
    description:
      "Club elegante e misto: il giovedì, per tradizione, è la sera dei gay.",
    image: null,
    certainty: "recurring",
    details: { dressCode: "elegante", notes: "Selezione all'ingresso." },
  }),
  S({
    name: "Ombretto",
    at: "lanterna",
    dow: 3,
    time: "19:00",
    end: "01:00",
    price: "gratis",
    arco: false,
    description:
      "Mercoledì da Lanterna: aperitivo lungo e DJ set pop, si balla sul marciapiede.",
    image: null,
    certainty: "unverified",
    certaintyNote: "Visto solo su un vecchio post, non si sa se continua.",
    details: { music: ["pop"] },
  }),

  // Monthly
  S({
    name: "Miele",
    at: "mammut",
    dow: 6,
    nth: 1,
    time: "22:30",
    end: "04:00",
    price: "10 €",
    arco: true,
    description:
      "Il primo sabato del mese il Mammut toglie i tavoli e diventa una pista per bear e chaser.",
    image: "flyer-miele",
    certainty: "recurring",
    details: { crowd: ["bear", "chaser"], music: ["pop", "disco"] },
  }),
  S({
    kind: "sauna",
    name: "Notte Finlandese",
    at: "vapore",
    dow: 5,
    nth: 1,
    time: "21:00",
    end: "04:00",
    price: "25 €",
    arco: true,
    description:
      "Il primo venerdì del mese la sauna resta aperta tutta la notte, solo naked, con DJ in area relax.",
    image: "flyer-notte-finlandese",
    certainty: "recurring",
    details: { dressCode: "naked" },
  }),
  S({
    kind: "cruising",
    name: "Suola",
    at: "ferro",
    dow: 5,
    nth: 3,
    time: "22:30",
    end: "04:00",
    price: "12 €",
    arco: true,
    description: "Serata fetish mensile per sneakers, tute e calzettoni.",
    image: "flyer-suola",
    certainty: "confirmed",
    details: { dressCode: "sneakers e sportswear", crowd: ["fetish"] },
  }),

  // Seasonal (a few weeks only)
  S({
    name: "Scivolone",
    at: "ghiaccio",
    dow: 5,
    from: "2026-12-04",
    to: "2027-01-29",
    time: "20:00",
    end: "23:30",
    price: "8 € con pattini",
    arco: false,
    description:
      "Pattini a noleggio e DJ set pop sul ghiaccio: il venerdì sera la pista diventa queer. Cadere fa parte del gioco.",
    image: "flyer-ghiaccio",
    certainty: "confirmed",
    details: {
      notes: "All'aperto, si annulla con la pioggia.",
      music: ["pop"],
    },
  }),
];

export const specials = [
  // December
  X({
    name: "PELO",
    arco: true,
    at: "capannone",
    date: "2026-12-05",
    time: "23:00",
    end: "05:00",
    price: "25 €",
    description:
      "Il party itinerante per bear e daddy fa tappa a Corsico: pop, dance e dark room.",
    image: "flyer-pelo",
    certainty: "confirmed",
    details: {
      crowd: ["bear", "daddy"],
      music: ["pop", "dance"],
      djs: ["Marco Sette", "Lady Brioche"],
    },
  }),
  X({
    kind: "cruising",
    name: "Notte di Sant'Ambrogio",
    arco: true,
    at: "tana",
    date: "2026-12-07",
    time: "21:00",
    end: "02:00",
    price: "10 €",
    description:
      "Apertura straordinaria per il patrono: cruising senza dress code.",
    image: null,
    certainty: "confirmed",
  }),
  X({
    kind: "cruising",
    name: "Festivo Naked",
    arco: true,
    at: "ferro",
    date: "2026-12-08",
    time: "15:00",
    end: "21:00",
    price: "12 €",
    description:
      "Per l'Immacolata il Ferro apre di pomeriggio, solo naked. Armadietti inclusi.",
    image: null,
    certainty: "confirmed",
    details: { dressCode: "naked" },
  }),
  X({
    name: "Merenda Disco",
    arco: false,
    at: "serra",
    date: "2026-12-13",
    time: "16:00",
    end: "22:00",
    price: "10 € con merenda",
    description:
      "Festa diurna della domenica: torte, spritz e disco anni 70 e 80 dalle quattro del pomeriggio.",
    image: "flyer-merenda",
    certainty: "confirmed",
    details: { music: ["disco", "anni 80"] },
  }),
  X({
    name: "Frastuono",
    arco: true,
    at: "capannone",
    date: "2026-12-19",
    time: "23:00",
    end: "06:00",
    price: "18 €",
    description:
      "Techno queer e inclusiva in un capannone di Corsico. Niente foto in pista.",
    image: "flyer-frastuono",
    certainty: "confirmed",
    details: {
      music: ["techno"],
      crowd: ["queer"],
      notes: "Niente telefoni in pista.",
    },
  }),
  X({
    kind: "cruising",
    name: "Christmas Party",
    arco: true,
    at: "tana",
    date: "2026-12-23",
    time: "21:00",
    end: "02:00",
    price: "12 € con buffet",
    description: "Buffet e brindisi prima di tornare in famiglia. Solo uomini.",
    image: "flyer-xmas-tana",
    certainty: "confirmed",
  }),
  X({
    name: "Maglioni Brutti",
    arco: false,
    at: "lanterna",
    date: "2026-12-24",
    time: "22:00",
    price: "gratis",
    description:
      "Chi non torna a casa per Natale si ritrova da Lanterna: maglioni brutti obbligatori.",
    image: null,
    certainty: "unverified",
    certaintyNote: "Annunciata a voce, nessuna locandina.",
  }),
  X({
    kind: "sauna",
    name: "Santo Stefano in Sauna",
    arco: true,
    at: "nebbia",
    date: "2026-12-26",
    time: "14:00",
    end: "24:00",
    price: "18 €",
    description: "Apertura festiva con tisane e panettone in area relax.",
    image: null,
    certainty: "confirmed",
  }),

  // New Year's Eve: three competing options
  X({
    name: "Capodanno Sbagliato",
    arco: false,
    at: "fossa",
    date: "2026-12-31",
    time: "23:30",
    end: "06:00",
    price: "20-30 € + prevendita",
    description:
      "Il Capodanno del Venerdì Sbagliato: due piste, performance e countdown in parrucca.",
    image: "flyer-capodanno-sbagliato",
    certainty: "confirmed",
    details: { notes: "Prezzo sale avvicinandosi alla data." },
  }),
  X({
    name: "Capodanno LACCA Open Bar",
    arco: false,
    at: "officina",
    date: "2026-12-31",
    time: "21:00",
    end: "05:00",
    price: "60 € open bar",
    description:
      "Cena a buffet, open bar fino alle tre e pista pop fino all'alba.",
    image: "flyer-capodanno-lacca",
    certainty: "confirmed",
  }),
  X({
    name: "Capodanno alla Serra",
    at: "serra",
    date: "2026-12-31",
    price: null,
    description:
      "La Serra annuncia una festa di Capodanno, ma non ha ancora detto a che ora né quanto costa.",
    image: null,
    certainty: "unverified",
    certaintyNote: "Data annunciata, nessun dettaglio.",
  }),

  // January
  X({
    name: "Brunch dei Sopravvissuti",
    arco: false,
    at: "serra",
    date: "2027-01-01",
    time: "13:00",
    end: "20:00",
    price: "25 € con brunch",
    description:
      "Il primo dell'anno dalle 13: uova, mimose e un DJ set che non fa male alla testa.",
    image: "flyer-brunch",
    certainty: "confirmed",
  }),
  X({
    name: "La Befana Vien di Notte",
    arco: false,
    at: "officina",
    date: "2027-01-06",
    time: "22:00",
    end: "03:00",
    price: "15 €",
    description:
      "Show drag alle 23 e poi si balla fino alle tre: il festivo dell'Epifania all'Officina Nove.",
    image: "flyer-befana",
    certainty: "confirmed",
    details: { performers: ["Carla Strass", "Mina Vagante"], music: ["pop"] },
  }),
  X({
    name: "Frastuono",
    arco: true,
    at: "capannone",
    date: "2027-01-23",
    time: "23:00",
    end: "06:00",
    price: "18 €",
    description: "Seconda data invernale della techno queer di Corsico.",
    image: "flyer-frastuono",
    certainty: "unverified",
    certaintyNote: "Di solito ogni cinque settimane, data non annunciata.",
  }),
  X({
    name: "COLOSSO 10",
    venue: "da annunciare",
    address: null,
    town: "Milano",
    date: "2027-01-30",
    time: "23:00",
    end: "07:00",
    price: "35-45 €",
    description:
      "Il grande circuit party compie dieci anni: go-go, DJ internazionali e quattromila persone.",
    image: "flyer-colosso",
    certainty: "unverified",
    certaintyNote: "Data annunciata, locale ancora segreto.",
    details: {
      crowd: ["gay", "muscle"],
      music: ["circuit", "house"],
      djs: ["Andrea Rovo", "DJ Torello"],
    },
  }),
  X({
    name: "Notte lunghissima del coro di Città Studi con ospiti a sorpresa e DJ fino a tardi",
    at: "fossa",
    date: "2027-01-15",
    time: "23:30",
    price: null,
    description:
      "Il coro festeggia la fine dei concerti di Natale: prima canta, poi balla. Ospiti a sorpresa.",
    image: null,
    certainty: "confirmed",
  }),
];
