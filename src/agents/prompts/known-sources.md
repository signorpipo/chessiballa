# Known nights and sources (seed list)

Starting knowledge for the Researcher, collected by hand on 2026-11-26. It is a hint list,
not a limit: the agent should still look for nights that are not here. Later the list is
meant to grow on its own between runs (ELIA-23).

"Readable" means a plain fetch without JavaScript or login returns the content, which is
what `web_fetch` can use.

## Area

Milan and the nearby hinterland only (for example Sesto San Giovanni, Corsico). Events in
other provinces are out, even when a Milan organiser runs them (e.g. Toilet Camp in
Sorisole, BG).

## Dance nights (main list)

"Fixed weekly card" means the code shows the night every week (`src/agents/weekly-nights.ts`):
report it only if you find an edition of its own in the time window.

| Night                   | Venue, address                                | Usual pattern                                                                                        | Best readable page                                                                                                                                      | Notes                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Toilet Club             | Amnesia, Via Alfonso Gatto, Milano            | Fri from 23:30, 15-25 €                                                                              | https://toiboy.it/ , https://linktr.ee/toiletclub                                                                                                       | Dated list of editions with ticket links. amnesiamilano.com does not list it.                                                                                                                                                                                                                                                                                                                   |
| RebelNight              | Q Club, Via Padova 21, Milano                 | Sat 00:00-05:00 in the night between Saturday and Sunday (the club opens at 23:45), ~20 € with drink | https://linktr.ee/qclubmilano , https://xceed.me/en/milano/club/q-club-milano , https://www.patroc.com/gay/milan/d/rebel-night-party.html               | Fixed weekly card: every Saturday.                                                                                                                                                                                                                                                                                                                                                              |
| SuperQueens             | Q Club, Via Padova 21, Milano                 | occasional Saturdays, drag show in the evening (28 Nov 2026: doors 20:00, show 22:00)                | https://linktr.ee/qclubmilano , https://xceed.me/en/milano/club/q-club-milano                                                                           | Separate from RebelNight. A show without dancing is out; check whether its ticket includes the party.                                                                                                                                                                                                                                                                                           |
| One Way                 | Via Felice Cavallotti 204, Sesto San Giovanni | Sat from 23:00, ARCO card                                                                            | https://www.arco.lgbt/en/club/one-way/                                                                                                                  | Fixed weekly card. onewaydisco.it has no events.                                                                                                                                                                                                                                                                                                                                                |
| Botox Matinée           | Circolo Botulino, Via Plezzo 16, Milano       | Sat 23:55 to Sun 09:00, ARCO card                                                                    | https://www.botoxmatinee.com/ , https://www.circolobotulino.com/                                                                                        | Fixed weekly card. Still active (Nov 2026). The venue site says "every Sunday morning": it is the same party (night Sat to Sun).                                                                                                                                                                                                                                                                |
| Il Borgo delle Perse    | The Beach, Via Arcangelo Corelli 62, Milano   | Sun: aperitivo 19:30, party 22-02, free entry                                                        | https://www.thebeachmilano.it/                                                                                                                          | Fixed weekly card. The Beach publishes one dated page per Sunday. Organised by Lecco Milano bar.                                                                                                                                                                                                                                                                                                |
| COX                     | rotating venues                               | roughly monthly circuit party                                                                        | https://www.coxparty.it/                                                                                                                                | Next Milan date known: 30 Jan 2027.                                                                                                                                                                                                                                                                                                                                                             |
| Il Padre XXL            | rotating (Main Club for Milan)                | occasional touring party from Turin                                                                  | https://www.mainclub.it/ , https://www.ticketnation.it/milano                                                                                           | ilpadrexxl.com is JS-only.                                                                                                                                                                                                                                                                                                                                                                      |
| Biscotto della Fortuna  | rotating (Gate, Amelia)                       | occasional                                                                                           | https://afterfortuna.com/                                                                                                                               | Check each edition for a queer angle.                                                                                                                                                                                                                                                                                                                                                           |
| Le Orrende              | rotating (e.g. Arca Milano)                   | about every two months, inclusive techno                                                             | none (Instagram only)                                                                                                                                   |                                                                                                                                                                                                                                                                                                                                                                                                 |
| Queer House Milano      | rotating (e.g. Farinami Garden)               | Sunday parties: buffet, karaoke, drag, DJ                                                            | https://www.queereventsmilano.com/queer-house-milano                                                                                                    |                                                                                                                                                                                                                                                                                                                                                                                                 |
| Contatto                | Corso Sempione 76, Milano                     | Sat 23:30-05:00, members (ARCO circuit), ~15 € plus card                                             | https://www.arco.lgbt/en/club/contatto/                                                                                                                 | Fixed weekly card. Historic gay club, reopened. Outside promoters hold nights there, e.g. Gatto Verde. Google also lists Friday, and Monday from 23, which ARCO does not; list only Saturday unless something dated says otherwise. Nothing dated on readable pages: programme on https://www.instagram.com/contatto.club . Search `"Contatto Club" Milano` plus the month for a dated edition. |
| Armani/Privé (Thursday) | Via Gastone Pisoni 3, Milano                  | Thu 23:30-03:00 (the club also opens Wed, Fri, Sat)                                                  | source link to show users: https://locations.armani.com/it/restaurants-cafes-and-clubs/italia/armani-priv%C3%A9-club-milano (JavaScript, not fetchable) | Mixed, upscale club. Fixed weekly card, with the holiday closures. Only Thursday draws a gay crowd, by custom and with no separate name. Some guides wrongly say Thursday is closed.                                                                                                                                                                                                            |
| Futura / SODA           | Corsico (MI)                                  | by programme, explicit party, no phones                                                              | https://sodaclubbing.com/                                                                                                                               | Unclear if gay or mixed.                                                                                                                                                                                                                                                                                                                                                                        |

## Places the site already shows

Their hours and weekly programme are in `src/agents/places.ts`, checked by hand on
2026-12-01, and the code adds them to every run. Don't report them. Report only dated
specials, which can be found on these pages:

| Place                                | Address                     | Where specials appear                                                                                                                          |
| ------------------------------------ | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Hot Dog Club (cruising, ARCO card)   | Via Oropa 3, Milano         | https://t.me/s/hotdogclubmilano , https://www.hotdogclubmilano.it/eventi-serate/                                                               |
| Depot (cruising, leather, ARCO card) | Via dei Valtorta 19, Milano | https://www.depotmilano.com/                                                                                                                   |
| Bangalov (cruising, ARCO card)       | Via Calabria 5, Milano      | https://www.arco.lgbt/en/club/bangalov/ (bangalov.com publishes the programme only as an image, ELIA-22)                                       |
| Company Club (bear bar, ARCO card)   | Via Benadir 14, Milano      | https://www.arco.lgbt/en/club/company-milano/ (companyclub.org is JS-only). Also organises events elsewhere, e.g. Mr Bear Italia at Black Hole |
| Afterline (disco bar)                | Via Sammartini 25, Milano   | https://www.afterline.it/le-iniziative-del-mese/ (partly stale)                                                                                |

Their usual weekly nights are in the place's card, not events: Labyrinth Mask, sauna night
and Naked & Underwear (Hot Dog), Senza Identità and Sunday naked (Depot), Open Mind and
NoFace (Bangalov), Friday Spa Lounge (Royal Hammam), Sexy Bar (Afterline).

Also shown, with nothing to check: Illumined, Royal Hammam, Fenix Sauna, Metrò, TBlue, Mono
Bar, Lecco Milano, Sui Generis, Red Cafè, LOLA, Pop, NoLoSo, Don't Tell Mama, Euforia.

## Organisers that move between venues

The Original / Enjoy Together (themed nights at Hot Dog and Depot), Company Club (bear
events), Il Padre XXL, COX, Queer Events Milano (RebelNight, SuperQueens, Queer House),
Toilet Club (specials at Black Hole, Base Milano), Hotparty Italy (cruising parties at
Depot and Hot Dog: https://t.me/s/hotpartyItaly). Search for their names together with
"Milano" and the month.

## Mainstream venues that sometimes host queer nights

Check their event pages for queer, bear, drag or fetish nights:

- Black Hole, Viale Umbria 118: https://www.blackholemilano.com/eventi-discoteche-milano-night-club-discoteca/
- Main Club, Via Carlo Boncompagni 44: https://www.mainclub.it/
- Alcatraz: https://www.alcatrazmilano.it/calendario/
- Santeria: https://santeria.milano.it/eventi/
- Base Milano, Via Bergognone 34: SAME SAME Club, a queer party with FLUIDOSTUDIO (one edition
  found, 30 Jan at 23:00, year not stated). Search `"SAME SAME Club" Base Milano`; the page of
  an edition is on base.milano.it and is readable
- Magazzini Generali, Via Pietrasanta 16: guides say La Boum runs Friday pop-ups here, but its
  own Instagram says "NEXT: 2070" (see Closed or dormant); show only a dated edition
- LIME Milano, Gate: no readable page found. "Gate Party" is listed by a guide at Via Benadir
  14A, the same address as Company Club; no current date found
- Fabrique, Magnolia, Tunnel, Ex Macello, Arci Bellezza, Rocket: no queer night found in a
  first search (2026-12-09). Names only, without a link on purpose: every link in this file
  is read before each run (up to 12,000 characters, a few thousand tokens each), so a page
  goes in only when it is likely to list queer nights. Search "<name> Milano queer" if the
  budget allows

## Porta Venezia bars with no programme found

Eppol Pie (Via Lecco) and Orange Spritz Bar (Via Tadino 4) come up in gay guides as part of
the Via Lecco scene, but no search result calls them gay or lists a regular programme. Not
shown; report only an edition that says it is queer or gay.

## DJs and performers often named

LoZelmo (Toilet), Erik Deep, Stefano Radda (pop, RebelNight; co-organises Il Padre in
Milan), Alice Bk. Drag performers: Croce Atroce, Khendrah, Laciotta. Useful to recognise
and link events, weak as search terms on their own.

## Aggregators and directories

| Source                                                                    | Use                                                                                                                    |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| https://www.arco.lgbt/en/destinations/milan/                              | Master list of member venues; each club page has address and weekly hours.                                             |
| https://www.patroc.com/gay/milan/clubs.html                               | Recurring gay parties with "next party" date, price and hours. Updated weekly.                                         |
| https://xceed.me/en/milano/events                                         | Dated events; open each event page for times. No working search.                                                       |
| https://www.ticketnation.it/milano                                        | Full Milan list in two pages (`?start=20`); event pages have prices. Nothing is labelled gay, judge by name and venue. |
| https://spartacus.gayguide.travel/goingout/europe/italy/milano-lombardia/ | Discovery list, many closed venues. Cross-check before using.                                                          |
| https://www.gaytravel4u.com/gay-milan-events/                             | Recurring info; its "next edition" dates are not proof.                                                                |
| Public Telegram channels at `https://t.me/s/<channel>`                    | Readable without login (e.g. hotdogclubmilano, AMN_CORE).                                                              |
| Ticket event pages on ticket.discoteche.it and mailticket.it              | Full details when a link points there.                                                                                 |

## Sources that do not work for the pipeline

- Blocked (403): misterbandb.com, ra.co, travelgay.com, gayout.com (Cloudflare check),
  gay.it, milanotoday.it, dice.fm, gaycities.com. Their text may still appear in search
  snippets; treat snippets as weak evidence.
- Need login: instagram.com, facebook.com. Do not try to fetch them.
- JavaScript-only: maps.google.com, ticketsms.it, taplink.cc, companyclub.org, ilpadrexxl.com.
- Outdated, don't use: milantourism.org (lists Plastic as open and Toilet as a cruising bar).
- Broken: metroclubmilano.it and tbluesauna.it (TLS errors).

## Closed or dormant (do not show)

La Boum (Instagram says "NEXT: 2070", website is stale; Google Maps and guides
still list it on Fridays), Plastic (closed 2025), District
272 (closed), JOIN the GAP / Wonder (no posts since 2024), Love Hub (closed for now; show
only if a reopening is announced). Spartacus-only names with dead websites and no 2026
trace: Club 23, Confused, G-Street, Glitter, Track Milano, K O Club, Nuova Idea.

## Out of scope

- Nights for queer women only (Eva+Eva, Butterfly, L-EX).
- Club privé for couples and mixed crowds (Nautilus, Sauna Milano in Via Comasina).
- Drag shows, pageants or theatre without dancing (e.g. Exotic Queen Italy).
- Anything outside the area above (e.g. Gothicsauna in Lugano).
