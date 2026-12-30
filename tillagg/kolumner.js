// Kolumnerna som går att välja. Lägg till en rad här så dyker den upp i
// inställningarna av sig själv.
//   namn      = i inställningarna och på små skärmar
//   rubrik    = i den breda tabellen
//   bredd     = cellens bredd på små skärmar. I den breda tabellen mäts den efter rubriken.
//   tal(p)    = värdet för en person: det som sorteras på. Lag sorteras på snittet.
//   visa(tal) = hur talet skrivs ut
//   rating    = vilken rating kolumnen visar. Döljs när Tjing redan visar samma rating.
//   namnlista = ingen kolumn, utan lagnamn och spelarnamn tillsammans, även när Tjing bara visar det ena
//   lagsnitt  = visas bara i laglistor, som ett enda värde: lagets snitt
//   grupp     = bara en kolumn per grupp kan vara vald åt gången
const medTecken = d => (d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '0');

const KOLUMNER = [
  { id: 'pdgaRating', namn: 'PDGA-rating', rubrik: 'PDGA-rating', bredd: 58, standard: true, rating: 'pdga',
    tal: p => p.pdgaRating || null,
    visa: String },
  { id: 'tjingRating', namn: 'Tjing-rating', rubrik: 'Tjing-rating', bredd: 58, standard: true, rating: 'tjing',
    tal: p => p.tjingRating || null,
    visa: String },
  { id: 'skillnad', namn: 'Skillnad (PDGA minus Tjing)', namnSmal: 'PDGA minus Tjing', rubrik: 'PDGA−Tjing', bredd: 58,
    grupp: 'skillnad',
    tal: p => (p.pdgaRating && p.tjingRating ? p.pdgaRating - p.tjingRating : null),
    visa: medTecken },
  { id: 'skillnadOmvand', namn: 'Skillnad (Tjing minus PDGA)', namnSmal: 'Tjing minus PDGA', rubrik: 'Tjing−PDGA', bredd: 58,
    grupp: 'skillnad',
    tal: p => (p.pdgaRating && p.tjingRating ? p.tjingRating - p.pdgaRating : null),
    visa: medTecken },
  { id: 'spelarnamn', namn: 'Både lagnamn och spelarnamn', lagsnitt: true, namnlista: true, standard: true },
  { id: 'snittPdga', namn: 'Lagets snitt, PDGA-rating', namnSmal: 'Snitt PDGA', rubrik: 'Snitt PDGA', bredd: 58, lagsnitt: true, standard: true,
    tal: p => p.pdgaRating || null,
    visa: String },
  { id: 'snittTjing', namn: 'Lagets snitt, Tjing-rating', namnSmal: 'Snitt Tjing', rubrik: 'Snitt Tjing', bredd: 58, lagsnitt: true,
    tal: p => p.tjingRating || null,
    visa: String }
];

const STANDARDVAL = { ...Object.fromEntries(KOLUMNER.map(k => [k.id, !!k.standard])), sprak: 'auto', grupper: 'en', gruppsnitt: false };
// grupper: 'en' = PDGA-rating, annars Tjing-rating. 'tjing' = tvärtom. 'bada' = båda. 'ingen' = visas inte.

// Texterna skrivs på svenska i koden och slås upp här när engelska är valt
const ENGELSKA = {
  "PDGA-rating": "PDGA rating",
  "Tjing-rating": "Tjing rating",
  "Skillnad (PDGA minus Tjing)": "Difference (PDGA minus Tjing)",
  "Skillnad (Tjing minus PDGA)": "Difference (Tjing minus PDGA)",
  "Både lagnamn och spelarnamn": "Both team name and player names",
  "Lagets snitt, PDGA-rating": "Team average, PDGA rating",
  "Lagets snitt, Tjing-rating": "Team average, Tjing rating",
  "Snitt PDGA": "Avg PDGA",
  "Snitt Tjing": "Avg Tjing",
  "Sortera på": "Sort by",
  "Föregående kolumn": "Previous column",
  "Nästa kolumn": "Next column",
  "Föregående kolumner": "Previous columns",
  "Fler kolumner": "More columns",
  "Välj kolumner": "Choose columns",
  "Bara i lagtävlingar": "Team events only",
  "Visas i spelar-, lag- och resultatlistor på tjing.se. Ändringar syns direkt.": "Shown under Players, Teams and Results on tjing.se. Changes take effect right away.",
  "Språk": "Language",
  "Rating under Groups": "Rating under Groups",
  "PDGA, annars Tjing": "PDGA, else Tjing",
  "Tjing, annars PDGA": "Tjing, else PDGA",
  "Lagets snitt under Groups": "Team average under Groups",
  "Snitt": "Average",
  "Båda": "Both",
  "Visa inte": "Hidden",
  "Bara den rating som Tjing inte redan visar läggs till.": "Adds only the rating Tjing doesn't show.",
  "* efter ett snitt: någon i laget saknar rating.": "* after an average: a player has no rating.",
  "Gillar du tillägget?": "Like the extension?",
  "Bjud mig på en kaffe": "Buy me a coffee",
  "Automatiskt": "Automatic",
  "Inofficiellt tillägg, utan koppling till Tjing.": "Unofficial extension, not affiliated with Tjing."
};

let engelska = false;
const oversatt = text => (engelska && ENGELSKA[text]) || text;
// 'sv', 'en' eller 'auto', som följer webbläsarens språk
function valjSprak(sprak) {
  engelska = sprak === 'en' || (sprak !== 'sv' && !/^sv\b/i.test(chrome.i18n.getUILanguage()));
}
