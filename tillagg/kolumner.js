// Kolumnerna som går att välja. Lägg till en rad här så dyker den upp i
// inställningarna av sig själv.
//   namn      = i inställningarna och på små skärmar
//   rubrik    = i den breda tabellen
//   bredd     = cellens bredd, breddBred = samma i den breda tabellen
//   tal(p)    = värdet för en person: det som sorteras på. Lag sorteras på snittet.
//   visa(tal) = hur talet skrivs ut
//   grupp     = bara en kolumn per grupp kan vara vald åt gången
const medTecken = d => (d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '0');

const KOLUMNER = [
  { id: 'pdgaRating', namn: 'PDGA-rating', rubrik: 'PDGA-rating', bredd: 58, breddBred: 116, standard: true,
    tal: p => p.pdgaRating || null,
    visa: String },
  { id: 'skillnad', namn: 'Skillnad (PDGA minus Tjing)', namnSmal: 'PDGA minus Tjing', rubrik: 'PDGA−Tjing', bredd: 58, breddBred: 116,
    grupp: 'skillnad',
    tal: p => (p.pdgaRating && p.tjingRating ? p.pdgaRating - p.tjingRating : null),
    visa: medTecken },
  { id: 'skillnadOmvand', namn: 'Skillnad (Tjing minus PDGA)', namnSmal: 'Tjing minus PDGA', rubrik: 'Tjing−PDGA', bredd: 58, breddBred: 116,
    grupp: 'skillnad',
    tal: p => (p.pdgaRating && p.tjingRating ? p.tjingRating - p.pdgaRating : null),
    visa: medTecken }
];

const STANDARDVAL = Object.fromEntries(KOLUMNER.map(k => [k.id, !!k.standard]));
