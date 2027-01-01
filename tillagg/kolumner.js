// Kolumnerna som går att välja. Lägg till en rad här så dyker den upp i
// inställningarna av sig själv.
//   namn      = i inställningarna och på små skärmar
//   rubrik    = i den breda tabellen
//   bredd     = cellens bredd på små skärmar. I den breda tabellen mäts den efter rubriken.
//   tal(p)    = värdet för en person: det som sorteras på. Lag sorteras på snittet.
//   visa(tal) = hur talet skrivs ut
//   rating    = vilken rating kolumnen visar. Döljs när Tjing redan visar samma rating.
//   kort      = kort namn, för val som delar rad i inställningarna
//   ikon      = ikon för ett snitt: vilken sorts rating det bygger på
//   lagsnitt  = visas bara i laglistor, som ett enda värde: lagets snitt
//   grupp     = bara en kolumn per grupp kan vara vald åt gången
const medTecken = d => (d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '0');

const snittKolumn = (id, namn, ikon, foljd) => ({
  id, namn, ikon, foljd, rubrik: 'Snitt', namnSmal: 'Snitt', bredd: 58, lagsnitt: true,
  tal: p => foljd.map(r => p[r + 'Rating']).find(Boolean) || null,
  visa: String
});

// En enda rating per spelare: den första hen har av dem i foljd. Ikonen vid talet säger vilken.
const ratingKolumn = (id, namn, foljd) => ({
  id, namn, foljd, rubrik: 'Rating', namnSmal: 'Rating', bredd: 66, blandad: true,
  tal: p => foljd.map(r => p[r + 'Rating']).find(Boolean) || null,
  visa: String
});

const KOLUMNER = [
  { id: 'pdgaRating', namn: 'PDGA-rating', kort: 'PDGA', rubrik: 'PDGA-rating', bredd: 58, standard: true, rating: 'pdga',
    tal: p => p.pdgaRating || null,
    visa: String },
  { id: 'tjingRating', namn: 'Tjing-rating', kort: 'Tjing', rubrik: 'Tjing-rating', bredd: 58, standard: true, rating: 'tjing',
    tal: p => p.tjingRating || null,
    visa: String },
  // Menyn "Rating i listor" (listRating) väljer bland ratingkolumnerna, se tolkaVal.
  ratingKolumn('ratingPdgaForst', 'PDGA, annars Tjing', ['pdga', 'tjing']),
  ratingKolumn('ratingTjingForst', 'Tjing, annars PDGA', ['tjing', 'pdga']),
  { id: 'skillnad', namn: 'Skillnad (PDGA minus Tjing)', kort: 'PDGA−Tjing', namnSmal: 'PDGA minus Tjing', rubrik: 'PDGA−Tjing', bredd: 58,
    grupp: 'skillnad',
    tal: p => (p.pdgaRating && p.tjingRating ? p.pdgaRating - p.tjingRating : null),
    visa: medTecken },
  { id: 'skillnadOmvand', namn: 'Skillnad (Tjing minus PDGA)', kort: 'Tjing−PDGA', namnSmal: 'Tjing minus PDGA', rubrik: 'Tjing−PDGA', bredd: 58,
    grupp: 'skillnad',
    tal: p => (p.pdgaRating && p.tjingRating ? p.tjingRating - p.pdgaRating : null),
    visa: medTecken },
  // Lagets snitt. Menyn "Lagsnitt i listor" (listsnitt) väljer en av dem, se tolkaVal.
  // foljd = ratingen varje spelare räknas med: den första hen har.
  snittKolumn('snittBlandat', 'Lagets snitt: PDGA, annars Tjing', 'blandat', ['pdga', 'tjing']),
  snittKolumn('snittTjingForst', 'Lagets snitt: Tjing, annars PDGA', 'blandat', ['tjing', 'pdga']),
  snittKolumn('snittPdga', 'Lagets snitt, PDGA-rating', 'pdga', ['pdga']),
  snittKolumn('snittTjing', 'Lagets snitt, Tjing-rating', 'tjing', ['tjing']),
  // Text i stället för tal. Under Results en egen kolumn, i den smala spelarlistan en rad under namnet.
  { id: 'klubb', namn: 'Klubb', kort: 'Klubb', rubrik: 'Klubb', bredd: 180, standard: true, text: true,
    tal: p => p.klubb || null,
    visa: String }
];

const STANDARDVAL = {
  ...Object.fromEntries(KOLUMNER.map(k => [k.id, !!k.standard])),
  sprak: 'auto', namn: '', spelarnamn: true, listRating: '', listNummer: false, listsnitt: '', grupper: 'en', gruppsnitt: true, gruppKlubb: true, gruppNummer: false, fastRubrik: true, doljMenyer: true, rondRating: 'en', rondKlubb: true, rondNummer: false
};
// Menyerna. listsnitt = lagets snitt i listor, grupper = spelarnas rating under Groups.
// 'en' = PDGA, annars Tjing. 'tjing' = Tjing, annars PDGA. 'ingen' = visas inte.
const LISTSNITT = { en: 'snittBlandat', tjing: 'snittTjingForst', baraPdga: 'snittPdga', baraTjing: 'snittTjing', ingen: null };
const LISTRATING = {
  en: ['ratingPdgaForst'], tjing: ['ratingTjingForst'], bada: ['pdgaRating', 'tjingRating'],
  baraPdga: ['pdgaRating'], baraTjing: ['tjingRating'], ingen: []
};
// namn = lagnamn och spelarnamn i lagtävlingar. 'bada', 'spelare' = bara spelarna,
// 'tjing' = det arrangören har valt. Hette spelarnamn och var en kryssruta till och med 1.23.
// Fyller i det som saknas och gör om värden som äldre versioner sparade
function tolkaVal(val) {
  // gruppsnitt = visa lagets snitt under Groups. Det följer spelarnas rating, och hade
  // en egen meny till och med 1.24.
  if (typeof val.gruppsnitt !== 'boolean') val.gruppsnitt = val.gruppsnitt !== 'ingen';
  if (!['en', 'tjing', 'ingen'].includes(val.grupper)) val.grupper = 'en';
  if (!(val.rondRating in LISTRATING)) val.rondRating = 'en';
  if (!['bada', 'spelare', 'tjing'].includes(val.namn)) val.namn = val.spelarnamn ? 'bada' : 'tjing';
  if (!(val.listsnitt in LISTSNITT)) val.listsnitt = 'en';
  // Ratingen i listor var två kryssrutor, PDGA och Tjing, till och med 1.28. Båda på var standard då.
  // Nu är det PDGA, annars Tjing, så det får den som aldrig har ändrat något.
  if (!(val.listRating in LISTRATING)) {
    val.listRating = val.pdgaRating ? (val.tjingRating ? 'en' : 'baraPdga') : val.tjingRating ? 'baraTjing' : 'ingen';
  }
  Object.values(LISTRATING).flat().forEach(id => { val[id] = LISTRATING[val.listRating].includes(id); });
  Object.values(LISTSNITT).filter(Boolean).forEach(id => { val[id] = id === LISTSNITT[val.listsnitt]; });
  return val;
}

// Vad lagets snitt under Groups räknas på: samma som lagets snitt i listorna. Är det dolt gäller
// valet för spelarnas rating under Groups, och är det också dolt PDGA, annars Tjing.
function gruppsnittVal(val) {
  return [val.listsnitt, val.grupper].find(v => v !== 'ingen') || 'en';
}

// Texterna skrivs på svenska i koden och slås upp här när engelska är valt
const ENGELSKA = {
  "PDGA-rating": "PDGA rating",
  "Tjing-rating": "Tjing rating",
  "Skillnad (PDGA minus Tjing)": "Difference (PDGA minus Tjing)",
  "Skillnad (Tjing minus PDGA)": "Difference (Tjing minus PDGA)",
  "Namn": "Names",
  "Lagnamn och spelare": "Team and players",
  "Bara spelare": "Players only",
  "Som på Tjing": "As on Tjing",
  "Lagets snitt, PDGA-rating": "Team average, PDGA rating",
  "Lagets snitt, Tjing-rating": "Team average, Tjing rating",
  "Lagets snitt: PDGA, annars Tjing": "Team average: PDGA, else Tjing",
  "Lagets snitt: Tjing, annars PDGA": "Team average: Tjing, else PDGA",
  "Snitt": "Average",
  "Snitt av PDGA": "Average of PDGA",
  "Snitt av Tjing": "Average of Tjing",
  "Snitt av PDGA och Tjing": "Average of PDGA and Tjing",
  "Snitt av Tjing och PDGA": "Average of Tjing and PDGA",
  "Sortera på": "Sort by",
  "Föregående kolumn": "Previous column",
  "Nästa kolumn": "Next column",
  "Föregående kolumner": "Previous columns",
  "Fler kolumner": "More columns",
  "Inställningar": "Settings",
  "Språk": "Language",
  "Automatiskt": "Automatic",
  "Fast rubrikrad i listor": "Sticky header in lists",
  "Göm menyer vid skrollning (dator)": "Hide menus on scroll (desktop)",
  "Listor (Players, Teams, Stats, Standings)": "Lists (Players, Teams, Stats, Standings)",
  "Grupper (Groups)": "Groups",
  "Spelarnas rating": "Player ratings",
  "Rating i listor": "Rating in lists",
  "Skillnad (+/−)": "Difference (+/−)",
  "Rondresultat (en rond under Results)": "Round results (one round under Results)",
  "Rating vid namnet": "Rating next to name",
  "Visa även": "Also show",
  "PDGA-nummer": "PDGA number",
  "PDGA och Tjing": "PDGA and Tjing",
  "Klubb": "Club",
  "Bara i lagtävlingar": "Team events only",
  "Lagsnitt i listor": "Team average in lists",
  "Lagsnitt i grupper": "Team average in Groups",
  "PDGA, annars Tjing": "PDGA, else Tjing",
  "Tjing, annars PDGA": "Tjing, else PDGA",
  "Bara PDGA": "PDGA only",
  "Bara Tjing": "Tjing only",
  "Visa inte": "Hidden",
  "* efter ett snitt: någon i laget saknar rating.": "* after an average: a player has no rating.",
  "R i en stjärna: snitt av både PDGA och Tjing.": "R in a star: average of both PDGA and Tjing.",
  "Gillar du tillägget?": "Like the extension?",
  "Bjud mig på en kaffe": "Buy me a coffee",
  "Inofficiellt tillägg, utan koppling till Tjing.": "Unofficial extension, not affiliated with Tjing."
};

let engelska = false;
const oversatt = text => (engelska && ENGELSKA[text]) || text;
// 'sv', 'en' eller 'auto', som följer webbläsarens språk
function valjSprak(sprak) {
  engelska = sprak === 'en' || (sprak !== 'sv' && !/^sv\b/i.test(chrome.i18n.getUILanguage()));
}
