// ==UserScript==
// @name         Rating+ for Tjing (unofficial)
// @description  Choose PDGA ratings, Tjing ratings or both on tjing.se. Also see the players in each team, team averages and ratings in groups.
// @description:sv  Välj rating på tjing.se: PDGA, Tjing eller båda. Se också spelarna i varje lag, lagets snitt och rating i grupperna.
// @namespace    https://github.com/Peiza/rating-for-tjing
// @author       Peiza
// @version      1.34.0
// @match        https://tjing.se/*
// @run-at       document-end
// @inject-into  content
// @noframes
// @grant        GM.getValue
// @grant        GM.setValue
// @grant        GM.addStyle
// @homepageURL  https://github.com/Peiza/rating-for-tjing
// @supportURL   https://github.com/Peiza/rating-for-tjing/issues
// @updateURL    https://raw.githubusercontent.com/Peiza/rating-for-tjing/main/userscript/rating-plus-for-tjing.meta.js
// @downloadURL  https://raw.githubusercontent.com/Peiza/rating-for-tjing/main/userscript/rating-plus-for-tjing.user.js
// ==/UserScript==

// Byggd av userscript/bygg.py. Ändra i tillagg/ eller userscript/skal.js, inte här.
(() => {
'use strict';
if (window.top !== window.self) return;

// ---------- Det som webbläsartillägget får av Chrome ----------

const harGM = typeof GM !== 'undefined' && !!GM.getValue && !!GM.setValue;
const lager = {
  async las() {
    try { return (harGM ? await GM.getValue('val') : JSON.parse(localStorage.getItem('rating-plus-val'))) || {}; } catch { return {}; }
  },
  async spara(val) {
    try { if (harGM) await GM.setValue('val', val); else localStorage.setItem('rating-plus-val', JSON.stringify(val)); } catch (e) { console.warn('[Rating+ for Tjing]', e); }
  }
};
const lyssnare = [];
const sparade = lager.las();   // ett löfte: läses en gång, sedan är det objektet som gäller
const chrome = {
  i18n: { getUILanguage: () => navigator.language || 'en' },
  storage: {
    sync: {
      get: (standard, klar) => sparade.then(val => klar({ ...standard, ...val })),
      set: (nytt, klar) => sparade.then(val => {
        const andringar = Object.fromEntries(Object.entries(nytt).map(([k, v]) => [k, { oldValue: val[k], newValue: v }]));
        Object.assign(val, nytt);
        lager.spara({ ...val });
        lyssnare.forEach(f => f(andringar));
        klar?.();
      })
    },
    onChanged: { addListener: f => lyssnare.push(f) }
  }
};

function laggTillStil(css) {
  const el = document.createElement('style');
  el.textContent = css;
  (document.head || document.documentElement).append(el);
}
const CSS_TEXT = "/* Utanför sidans egen layout, så att raden aldrig bryts oavsett grid eller flex */\n.xk-celler { position: absolute !important; top: 0; bottom: 0; display: flex !important; align-items: center; }\n.xk-cell, .xk-rubrik { box-sizing: border-box; padding: 0 4px; text-align: right; flex: 0 0 auto; white-space: nowrap; }\n.xk-cell { display: flex !important; flex-direction: column; justify-content: center; }\n.xk-varde { display: block !important; overflow: hidden; text-overflow: ellipsis; line-height: var(--xk-radhojd, 30px); color: inherit; }\n.xk-rubriker { position: absolute !important; top: 0; bottom: 0; display: flex !important; align-items: center; pointer-events: none; }\n.xk-cell:not(.xk-snitt) { transform: translateY(var(--xk-y, 0px)); }\n/* Lagnamnet ovanför spelarna, när Tjing bara visar dem */\n.xk-lagnamn { position: absolute !important; display: block !important; pointer-events: none; font-size: 14px !important; line-height: 20px !important; color: #5f6275; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; visibility: visible !important; opacity: 1 !important; }\n/* Spelarnas namn under lagnamnet */\n.xk-namnlista { position: absolute !important; display: block !important; pointer-events: none; text-align: left; visibility: visible !important; opacity: 1 !important; }\n.xk-spelare { display: block !important; font-size: 14px; line-height: 20px; color: #5f6275; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n\n.xk-namnlista.xk-ensam .xk-spelare { font-size: inherit; line-height: 22px; color: inherit; }\n.xk-under.xk-ensam .xk-spelare { font-size: 14px; color: inherit; }\n\n/* Breda tabellen är vänsterställd */\n.xk-bred .xk-cell, .xk-bred .xk-rubrik { text-align: left; padding: 0; }\n\n/* Smala tabellen: egna pilar och rubrik, i samma stil som Tjings */\n.xk-nav { position: absolute; top: 0; right: 0; bottom: 0; display: flex; overflow: hidden; visibility: visible; }\n.xk-pil { display: flex; align-items: center; justify-content: center; min-width: 0; text-align: center; width: 40px; border: 0; margin: 0; padding: 0; background: #e8e9ee; color: #2f323c; cursor: pointer; }\n.xk-pil:disabled { background: transparent; color: #c9cad3; cursor: default; }\n.xk-pil:focus-visible { outline: 2px solid #2f323c; outline-offset: -3px; }\n.xk-etikett { position: absolute; left: 12px; right: 92px; top: 0; bottom: 0; display: flex; align-items: center; white-space: nowrap; overflow: hidden; }\n\n/* Breda tabellen: pilar när alla våra kolumner inte ryms */\n.xk-blad { display: flex !important; margin-left: auto; pointer-events: auto; border-radius: 6px; overflow: hidden; }\n.xk-blad .xk-pil { width: 24px; height: 28px; flex: none; }\n\n/* Resultatsidan: högerställda kolumner, och på små skärmar en egen rad under namnet */\n.xk-hoger .xk-rubrik { display: flex !important; align-self: stretch; align-items: center; justify-content: flex-start; flex-direction: row-reverse; padding: 0 4px; }\n.xk-hoger .xk-sortpil { margin: 0 8px 0 0; }\n.xk-under { position: absolute !important; right: 12px; display: block !important; pointer-events: none; text-align: left; visibility: visible !important; opacity: 1 !important; }\n.xk-linje { display: flex !important; gap: 10px; height: 19px; align-items: baseline; font-size: 13px; line-height: 19px; color: #5f6275; white-space: nowrap; }\n.xk-linje .xk-spelare { flex: 0 1 auto; min-width: 0; margin-right: auto; font-size: 13px; line-height: 19px; }\n.xk-del { flex: none; }\n.xk-tal { color: #2f323c; }\n\n/* Grupperna: rating under klassen, i höjd med efternamnet */\n.xk-grupp { position: absolute !important; z-index: 1; display: flex !important; align-items: center; gap: 8px; white-space: nowrap; visibility: visible !important; opacity: 1 !important; }\n\n/* Lagets spelare under lagnamnet i ett gruppkort */\n.xk-laget { display: block !important; text-align: left; font-size: 14px !important; line-height: 21px !important; }\n.xk-lagrad { display: flex !important; justify-content: space-between; gap: 8px; height: 21px; line-height: 21px; }\n.xk-lagklubb { display: block !important; height: 15px; margin-top: -3px; margin-bottom: 3px; font-size: 12px !important; line-height: 15px !important; color: #7f8297; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.xk-grupp:not(.xk-ist) .xk-nr { flex: none; color: #2f323c; }\n.xk-grupp:not(.xk-ist) .xk-del .xk-nr { margin-right: 9px; }\n.xk-topprad { justify-content: flex-start; align-items: flex-start; gap: 10px; }\n.xk-topprad .xk-tal { min-width: 0 !important; }\n.xk-topprad .xk-stjarna { width: auto; }\n.xk-lagspelare { min-width: 0; overflow: hidden; text-overflow: ellipsis; color: #5f6275; }\n.xk-lagtal { display: flex !important; flex: none; gap: 8px; }\n\n.xk-snittrad { height: 24px; margin-top: 2px; padding-top: 2px; border-top: 1px solid rgb(47 50 60 / 12%); }\n\n/* Lagnamn och snitt på en rad */\n.xk-lagrubrik { justify-content: flex-start; gap: 10px; height: 21px; font-size: 14px !important; line-height: 21px !important; }\n/* Statistiken. Inget eget lager, så att den fasta rubrikraden täcker ratingen. */\n.xk-grupp.xk-ist { z-index: auto; flex-wrap: wrap; align-content: flex-start; row-gap: 0; pointer-events: none; gap: 8px; font-size: 12px !important; line-height: 15px !important; color: #5f6275; }\n.xk-ist .xk-del { height: 15px; display: inline-flex !important; align-items: center; justify-content: flex-end; }\n.xk-ist .xk-tal { min-width: 0; }\n.xk-ist .xk-r { width: 10px; height: 10px; }\n.xk-ist .xk-romb { width: 12px; height: 12px; }\n.xk-ist .xk-nr { flex: none; height: 15px; }\n.xk-linje .xk-nr { flex: none; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }\n.xk-ist .xk-klubb { flex: 1 1 90px; min-width: 0; height: 15px; overflow: hidden; text-overflow: ellipsis; }\n/* Med mus: rutan med båda ratingarna när man pekar på talet */\n@media (hover: hover) {\n  .xk-ist [title], .xk-under .xk-del[title] { pointer-events: auto; }\n  .xk-ist [title] { cursor: pointer; }\n}\n.xk-grupp.xk-lagrubrik .xk-tal { min-width: 0; }\n.xk-lagrubrik .xk-stjarna { width: auto; }\n.xk-flerrad { display: block !important; height: auto; white-space: normal; line-height: 20px !important; }\n.xk-flerrad .xk-lagspelare { margin-right: 10px; overflow-wrap: anywhere; }\n.xk-flerrad .xk-lagtal { display: inline-flex !important; white-space: nowrap; }\n.xk-del .xk-blandat { width: 14px; height: 14px; margin: 0 2px 0 -1px; vertical-align: -3px; }\n\n/* Smal resultatsida med en spelare per rad: rating till höger om namnet */\n.xk-bredvid .xk-linje { position: absolute; right: 0; gap: 8px; }\n\n/* R-ikonen före rating, som på Tjing */\n.xk-rtext { display: inline-flex !important; align-items: center; }\n.xk-r { width: 12px; height: 12px; flex: none; margin-right: 4px; }\n.xk-romb { width: 15px; height: 15px; }\n.xk-r path { fill: currentColor; fill-rule: evenodd; stroke: none; }\n.xk-del .xk-r { fill: #7f8297; color: #7f8297; display: inline-block; width: 10px; height: 10px; margin-right: 3px; vertical-align: -1px; }\n.xk-del .xk-romb { width: 12px; height: 12px; vertical-align: -2px; }\n\n/* PDGA-rating länkar till pdga.com */\n.xk-lank { font: inherit !important; letter-spacing: inherit !important; color: inherit !important; text-decoration: none !important; cursor: pointer; pointer-events: auto; }\n.xk-lank:hover, .xk-lank:focus-visible { text-decoration: underline !important; }\n\n/* Raka kolumner: ikonen och talet har alltid lika bred plats */\n.xk-grupp .xk-tal, .xk-bredvid .xk-tal { display: inline-block !important; position: relative; min-width: var(--xk-tal, 0); text-align: right; font-variant-numeric: normal; }\n.xk-grupp .xk-r:not(.xk-romb), .xk-bredvid .xk-r:not(.xk-romb) { margin: 0 4px 0 1px; }\n/* Eget typsnitt: i Tjings är asterisken väldigt liten. Utan bredd, så att talen ändå står rakt. */\n.xk-stjarna { display: inline-block !important; width: 0; overflow: visible; text-indent: 1px; vertical-align: -.12em; font: bold 1.4em/0 Arial, Helvetica, sans-serif !important; letter-spacing: 0; color: #2f323c; }\n\n/* Snittkolumnerna: ikon och tal, med asterisken utanför så att talen står rakt */\n.xk-snitt .xk-r { display: inline-block; margin: 0 5px 0 1px; vertical-align: -1px; }\n.xk-snitt .xk-romb { width: 14px; height: 14px; margin: 0 4px 0 0; vertical-align: -2px; }\n.xk-snitt .xk-r, .xk-snittlinje .xk-r { color: #7f8297; }\n.xk-snitt .xk-tal { display: inline-block !important; position: relative; min-width: 1.8em; text-align: right; color: inherit; }\n.xk-snitt .xk-varde { overflow: visible; }\n.xk-bred .xk-snitt .xk-tal:first-child { text-align: left; }\n/* En enda rating per spelare: ikon och tal */\n.xk-blandad .xk-r { display: inline-block; margin: 0 5px 0 1px; vertical-align: -1px; color: #7f8297; }\n.xk-blandad .xk-romb { width: 14px; height: 14px; margin: 0 4px 0 0; vertical-align: -2px; }\n.xk-blandad .xk-tal { color: inherit; }\n/* Klubben: text i en kolumn, sist på raden under namnet eller ensam under namnet */\n.xk-text, .xk-hoger .xk-rubrik.xk-text { text-align: left; padding: 0 4px 0 20px; }\n.xk-hoger .xk-rubrik.xk-text { flex-direction: row; }\n.xk-linje .xk-klubb { flex: 0 1 auto; min-width: 90px; overflow: hidden; text-overflow: ellipsis; }\n.xk-klubbrad { position: absolute !important; display: block !important; pointer-events: none; font-size: 12px !important; line-height: 15px !important; color: #7f8297; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; visibility: visible !important; opacity: 1 !important; transition: none !important; }\n.xk-snittlinje .xk-r { margin-left: 2px; }\n.xk-snittlinje .xk-stjarna { width: auto; }\n\n/* Sorterbara rubriker */\n.xk-sort { cursor: pointer; pointer-events: auto; }\n.xk-rubriker .xk-sort { align-self: stretch; display: flex !important; align-items: center; justify-content: flex-start; }\n.xk-sort:focus-visible { outline: 2px solid #2f323c; outline-offset: -3px; }\n/* Ny placeringssiffra när vi sorterar; Tjings egen text lämnas orörd */\n[data-xk-nr] { font-size: 0 !important; }\n[data-xk-nr]::before { content: attr(data-xk-nr); font-size: var(--xk-storlek, 16px); }\n\n.xk-chevron { width: 16px; height: 16px; flex: none; }\n.xk-sortpil { width: 12px; height: 13px; flex: none; margin-left: 8px; }\n.xk-chevron path, .xk-sortpil path { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: square; }\n.xk-sortpil path { stroke-linecap: butt; }\n\n/* En rond: rating och klubb efter namnet, eller på en egen rad under det på smal skärm.\n   Det som inte ryms bryts till en rad som inte syns. */\nxk-rond { display: inline-flex !important; flex-wrap: wrap; align-items: center; column-gap: 12px; overflow: hidden; height: 15px; font-size: 12px !important; font-weight: 400 !important; line-height: 15px !important; letter-spacing: 0; color: #5f6275; text-align: left; white-space: nowrap; visibility: visible !important; opacity: 1 !important; }\nxk-rond *, xk-info * { font-size: inherit !important; font-weight: 400 !important; line-height: inherit !important; }\nxk-rond .xk-stjarna, xk-info .xk-stjarna { font-size: 1.4em !important; font-weight: 700 !important; line-height: 0 !important; }\nxk-rond.xk-vid { vertical-align: middle; margin-top: -4px; margin-bottom: -4px; }\nxk-rond.xk-nedan { vertical-align: -16px; }\nxk-rond .xk-nr { flex: none; min-width: var(--xk-nr, 0); }\nxk-rond, xk-rond *:not(.xk-stjarna) { font-family: var(--xk-typ, inherit) !important; }\nxk-rond .xk-del, .xk-laginfo .xk-del { display: inline-flex !important; align-items: center; height: 15px; flex: none; font-weight: 400; }\nxk-rond .xk-r, .xk-laginfo .xk-r { vertical-align: 0; margin: 0 3px 0 1px; }\nxk-rond .xk-romb, .xk-laginfo .xk-romb { margin: 0 2px 0 0; }\nxk-rond .xk-tal { min-width: var(--xk-tal, 0); text-align: left; color: #2f323c; }\nxk-rond .xk-klubb { flex: 1 1 56px; min-width: 0; overflow: hidden; text-overflow: ellipsis; }\nxk-rond.xk-liten { height: 11px; font-size: 10px !important; line-height: 11px !important; column-gap: 8px; vertical-align: -12px; }\nxk-rond.xk-liten .xk-del { height: 11px; }\nxk-rond.xk-liten .xk-r { width: 8px; height: 8px; }\nxk-rond.xk-liten .xk-romb { width: 10px; height: 10px; }\nxk-rond.xk-luftig { height: 13px; font-size: 11px !important; line-height: 13px !important; vertical-align: -15px; }\nxk-rond.xk-luftig .xk-del { height: 13px; }\nxk-rond.xk-luftig .xk-r { width: 9px; height: 9px; }\nxk-rond.xk-luftig .xk-romb { width: 11px; height: 11px; }\n\n/* En rond: den utfällda rutan */\nxk-info { text-align: left; visibility: visible !important; opacity: 1 !important; }\n.xk-spelarinfo { display: block !important; max-width: 100%; font-size: 13px; line-height: 18px; color: #2f323c; }\n.xk-uppgift { display: block !important; overflow-wrap: anywhere; }\n.xk-vad { color: #7f8297; }\n.xk-laginfo { display: block !important; margin: 0 0 4px; font-size: 12px !important; line-height: 15px !important; color: #5f6275; }\n.xk-laginfo .xk-uppgift { display: flex !important; gap: 8px; }\n.xk-laginfo .xk-klubb { display: block !important; overflow-wrap: anywhere; }\n@keyframes xk-glid { from { transform: translateY(-10px); } }\n@media (prefers-reduced-motion: no-preference) { xk-info.xk-glid { animation: xk-glid .18s ease-out; } }\n\n/* Lagets spelare under statistiken på smal skärm, två i bredd */\n.xk-lagruta { display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 16px; box-sizing: border-box; margin-top: 4px; padding: 16px; border-radius: 8px; background: #f4f4f4; font-size: 13px; line-height: 20px; color: #5f6275; }\nxk-info.xk-lagruta .xk-medlemsnamn { font-size: 14px !important; line-height: 20px !important; color: #2f323c; overflow-wrap: anywhere; }\n.xk-medlem { min-width: 0; }\n.xk-medlem .xk-uppgift { display: flex !important; flex-wrap: wrap; column-gap: 8px; }\n.xk-medlem .xk-del { display: inline-flex !important; align-items: center; }\n.xk-medlem .xk-r { margin: 0 3px 0 1px; }\n.xk-medlem .xk-romb { margin: 0 2px 0 0; }\n.xk-medlem .xk-klubb { display: block !important; overflow-wrap: anywhere; }\n.xk-tat.xk-spelarinfo { font-size: 12px !important; line-height: 15px !important; }\n.xk-tat.xk-spelarinfo .xk-uppgift:first-child { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.xk-tat.xk-laginfo { margin: 0; line-height: 13px !important; }\n.xk-tat .xk-klubb { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.xk-tatast.xk-laginfo { display: flex !important; flex-wrap: wrap; align-items: center; column-gap: 8px; height: 13px; line-height: 13px !important; overflow: hidden; }\n.xk-tatast .xk-uppgift { display: contents !important; }\n.xk-tatast .xk-del { height: 13px; }\n.xk-tatast .xk-klubb { flex: 1 1 50px; min-width: 0; }\n\n/* Tjings övergångar ska inte animera våra element */\n.xk-celler, .xk-rubriker, .xk-nav, .xk-etikett,\n.xk-namnlista, .xk-lagnamn, .xk-under, .xk-grupp, .xk-grupp *, .xk-celler *, .xk-rubriker *, .xk-nav *, .xk-etikett * { transition: none !important; }\n\n/* Tjings regler för rader och rubriker ska inte kunna dölja våra kolumner */\n.xk-celler, .xk-cell, .xk-varde, .xk-rubriker, .xk-rubrik { visibility: visible !important; opacity: 1 !important; }\n";
if (typeof GM !== 'undefined' && GM.addStyle) Promise.resolve(GM.addStyle(CSS_TEXT)).catch(() => laggTillStil(CSS_TEXT));
else laggTillStil(CSS_TEXT);

// ---------- Tillägget ----------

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


// Lägger till kolumner i spelar- och laglistorna på tjing.se.
// Tjings sida saknar stabila klassnamn. Raderna hittas därför via namnen i
// API-svaret, inte via CSS-klasser.
(() => {
  const API = 'https://api.tjing.se/graphql';
  const SIDA = /^\/event\/([0-9a-f-]{36})\/(players|teams)\/(confirmed|waitinglist)/i;
  // Ställningen, för alla klasser eller en i taget
  const RESULTAT = /^\/event\/([0-9a-f-]{36})\/results(?:\/[0-9a-f-]{36})?\/?$/i;
  // En rond. Hålresultaten ligger i en egen tabell bredvid med samma radhöjd, så raderna får inte växa.
  const ROND = /^\/event\/([0-9a-f-]{36})\/results\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/?$/i;
  // Grupperna, en rond i taget
  const GRUPPER = /^\/event\/([0-9a-f-]{36})\/groups(?:\/|$)/i;
  // Statistiken: samma sorts lista som resultaten, men full av Tjings egna kolumner
  const STATS = /^\/event\/([0-9a-f-]{36})\/stats(?:\/|$)/i;
  // Hål för hål, i statistiken. Där finns inga spelare, bara rubrikraden att fästa.
  const HAL = /^\/event\/[0-9a-f-]{36}\/hole-by-hole(?:\/|$)/i;
  // Alla tävlingens sidor, även Home, Groups och Messages
  const TAVLING = /^\/event\/[0-9a-f-]{36}(?:\/|$)/i;
  const MAX_ALDER = 5 * 60 * 1000;   // hämta om efter fem minuter
  const OMFORSOK  = 30 * 1000;       // vänta minst så här länge efter fel/okänd rad

  let val = { ...STANDARDVAL };
  // Ändrat utseende utanför listan, t.ex. ett sidhuvud som följer med när man skrollar,
  // rör oss oftast inte. Vänta tills det är över och kontrollera en gång.
  let senare = null;
  const observator = new MutationObserver(andringar => {
    const yta = tabellYta?.isConnected ? tabellYta : null;
    const angar = m => m.type !== 'attributes' || !yta || yta.contains(m.target) || m.target.contains(yta);
    if (andringar.some(angar)) planera();
    else { clearTimeout(senare); senare = setTimeout(planera, 700); }
  });
  const cache = new Map();           // nyckel -> { tid, laddar, anmalningar }
  let timer = null;
  let tabeller = null;               // rubrikrader och rader som ritades senast
  let tabellYta = null;              // Tjings tabell, med rubrikrad och rader
  let sortering = null;              // { id, fallande, eventId } när vi sorterar, annars Tjings ordning
  let bredSida = 0;                  // breda tabellen: vilken grupp av våra kolumner som visas
  let egenSida = -1;                 // smala tabellen: vilken av våra sidor som visas (-1 = Tjings)

  // Tjing öppnar spelarkortet inuti raden. Text i sådant som svävar ovanpå räknas inte.
  let svavande = [];
  const svavar = nod => svavande.some(s => s.contains(nod));

  const normalisera = s => (s || '').normalize('NFC').replace(/\s+/g, ' ').trim();

  // ---------- Hämtning ----------

  async function fraga(query) {
    const svar = await fetch(API, {
      method: 'POST', credentials: 'omit', signal: AbortSignal.timeout(20000),
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query })
    });
    const json = await svar.json();
    if (json.errors || !json.data) throw new Error(json.errors?.[0]?.message || `HTTP ${svar.status}`);
    return json.data;
  }

  async function hamtaAnmalningar({ eventId, lag, status }, klassfalt = 'name type', klubbfalt = 'club mainClubName') {
    const falt   = lag ? 'eventTeamRegistrations' : 'eventRegistrations';
    const person = 'user { firstName lastName profile { pdgaNumber pdgaRating tjingRating ' + klubbfalt + ' } }';
    const vem    = lag ? `team { name teamPlayers { status ${person} } }` : person;
    const alla   = [];
    for (let skip = 0; ; skip += 100) {
      const sida = (await fraga(`{ ${falt}(eventId: "${eventId}", status: ${status}, first: 100, skip: ${skip},
        orderBy: createdAt, direction: ASC) { division { ${klassfalt} } ${vem} } }`))[falt] || [];
      alla.push(...sida);
      if (sida.length < 100) return alla.map(a => tillRad(a, lag));
    }
  }

  function tillRad(a, lag) {
    const godkanda = (a.team?.teamPlayers || []).filter(t => t.status === 'ACCEPTED');
    const users = lag ? godkanda.map(t => t.user) : [a.user];
    const person = u => ({ ...u.profile, klubb: normalisera(u.profile?.mainClubName || u.profile?.club), namn: normalisera(`${u.firstName || ''} ${u.lastName || ''}`) });
    return {
      lag,
      // Även de som inte har tackat ja än kan synas i listan
      alla:     lag ? (a.team?.teamPlayers || []).map(t => t.user).filter(Boolean).map(person) : [],
      namn:     normalisera(lag ? a.team?.name : `${a.user?.firstName || ''} ${a.user?.lastName || ''}`),
      klass:    [a.division?.type, a.division?.name].map(normalisera).filter(Boolean),
      personer: users.filter(Boolean).map(person)
    };
  }

  function dataFor(sida) {
    const nyckel = `${sida.eventId}|${sida.lag}|${sida.status}`;
    const post = cache.get(nyckel) || { tid: 0, laddar: false, rader: null };
    cache.set(nyckel, post);
    return post;
  }

  // Sidans data, som hämtas om den saknas eller har blivit gammal
  function farsk(sida) {
    const post = dataFor(sida);
    if ((!post.rader || Date.now() - post.tid > MAX_ALDER) && Date.now() >= (post.vantaTill || 0)) ladda(sida, post);
    return post;
  }

  function ladda(sida, post) {
    if (post.laddar) return;
    post.laddar = true;
    post.tid = Date.now();
    hamtaAnmalningar(sida)
      // Klubben och klasskoden är inte nödvändiga: klara oss utan dem om API:et säger nej
      .catch(e => { if (/club/i.test(e.message)) return hamtaAnmalningar(sida, 'name type', ''); throw e; })
      .catch(e => { if (/type/.test(e.message)) return hamtaAnmalningar(sida, 'name', ''); throw e; })
      .then(rader => { post.rader = rader; post.fel = 0; })
      .catch(e => {
        // Försök igen av oss själva, först snabbt och sedan allt glesare
        post.fel = (post.fel || 0) + 1;
        const vanta = Math.min(1000 * 2 ** (post.fel - 1), 60000);
        post.vantaTill = Date.now() + vanta;
        if (post.fel <= 8) setTimeout(planera, vanta + 50);
        console.warn(`[Rating+ for Tjing] Hämtningen misslyckades, försök ${post.fel}.`, e.message);
      })
      .finally(() => { post.laddar = false; planera(); });
  }

  // ---------- Hitta rader ----------

  // Bara den text som syns. Tjing har ibland dold text i samma element.
  function synligText(el) {
    let text = '';
    const noder = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (noder.nextNode()) {
      const r = document.createRange();
      r.selectNodeContents(noder.currentNode);
      if (r.getClientRects().length && !svavar(noder.currentNode)) text += noder.currentNode.data;
    }
    return normalisera(text);
  }

  // Placering: "4", delad "T4" eller t.ex. "DNF"
  const arNummer = el => /^(T?\d+[.:]?|DNF|DNS|DQ|-|–)$/i.test(synligText(el));

  // En rad är närmaste element där namnet har ett placeringsnummer i en cell
  // före sig och minst en cell med innehåll efter sig
  function hittaRad(namnEl) {
    let cell = namnEl;
    for (let i = 0; cell.parentElement && i < 8; i++, cell = cell.parentElement) {
      const celler = egna(cell.parentElement);
      const plats = celler.indexOf(cell);
      if (plats > 0 && celler.slice(0, plats).some(arNummer)
          && celler.slice(plats + 1).some(c => synligText(c))) return cell.parentElement;
    }
    return null;
  }

  // Alla element vars egen text är ett av namnen, oavsett vilken sorts element det är
  function hittaNamn(perNamn) {
    const traffar = new Map();
    const noder = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (noder.nextNode()) {
      const el = noder.currentNode.parentElement;
      if (!el || traffar.has(el) || /^(script|style|option)$/i.test(el.tagName) || el.closest('[class*="xk-"]')) continue;
      let namn = normalisera(noder.currentNode.data);
      if (!namn) continue;
      if (!perNamn.has(namn)) namn = normalisera([...el.childNodes].filter(n => n.nodeType === 3).map(n => n.data).join(''));
      if (perNamn.has(namn)) traffar.set(el, namn);
    }
    return traffar;
  }

  const egna = el => [...el.children].filter(c => !/^xk-/i.test(c.tagName));

  // Varje synlig text för sig, t.ex. en per spelare i laget. PDGA-numret kan
  // läsas även när kolumnen är dold, som i den smala tabellen.
  function texter(el, avenDolda) {
    const lista = [];
    const noder = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (noder.nextNode()) {
      const r = document.createRange();
      r.selectNodeContents(noder.currentNode);
      if (noder.currentNode.data.trim() && !svavar(noder.currentNode) && (avenDolda || r.getClientRects().length)) lista.push(normalisera(noder.currentNode.data));
    }
    return lista;
  }
  const ratingText = el => texter(el).join('|');
  // Tjing visar Tjing-rating i vissa tävlingar och PDGA-rating i andra. För lag
  // visas bara två siffror, lagets lägsta och högsta.
  const harRatingen = (cell, r) => {
    const text = ratingText(cell);
    return ['tjingRating', 'pdgaRating'].some(falt => {
      const med = r.personer.map(p => p[falt]).filter(Boolean);
      if (!med.length) return false;
      return text === r.personer.map(p => String(p[falt] || '-')).join('|')
        || (r.personer.length > 1 && text === `${Math.min(...med)}|${Math.max(...med)}`);
    });
  };

  // Vilken rating Tjing själv visar i listan, enligt rubriken: "PDGA" eller "Tjing"
  // ("PDGA#" är numret). I den smala tabellen kan rubriken ligga på en annan sida.
  function visadRating(huvud, bred) {
    if (!huvud) return null;
    const synliga = [], dolda = [];
    const noder = document.createTreeWalker(huvud, NodeFilter.SHOW_TEXT);
    while (noder.nextNode()) {
      const el = noder.currentNode.parentElement;
      const rubrik = normalisera(noder.currentNode.data).match(/^\W*(pdga|tjing)$/i);
      if (rubrik && !el.closest('[class*="xk-"]')) (textRuta(el) ? synliga : dolda).push(rubrik[1].toLowerCase());
    }
    return synliga[0] || (bred ? null : dolda[0]) || null;
  }

  // På resultatsidan står klassen inte i raden utan som rubrik eller val ovanför tabellen
  function klassOvanfor(kandidater, rad) {
    // I en rond står klassen först i själva tabellen
    let el = ROND.test(location.pathname) ? rad.parentElement : rad.parentElement.parentElement;
    for (let i = 0; i < 3 && (el = el.previousElementSibling); i++) {
      const val = [...el.querySelectorAll('select')].map(x => x.selectedOptions[0]?.text || '').join(' ');
      const text = `${synligText(el)} ${val}`;
      const traff = kandidater.filter(k => k.klass.some(namn => namn.length > 3 && text.includes(namn)));
      if (traff.length) return traff;
    }
    return kandidater;
  }

  // Samma namn kan finnas flera gånger: skilj på klass, PDGA-nummer och Tjing-rating.
  // Går det ändå inte att avgöra visas hellre ingenting än fel persons uppgifter.
  function valjRad(kandidater, rad) {
    if (kandidater.length === 1) return kandidater[0];
    const celler = egna(rad);
    let kvar = kandidater.filter(k => celler.some(c => k.klass.includes(synligText(c))));
    if (kvar.length === 0 && [RESULTAT, ROND, STATS].some(s => s.test(location.pathname))) kvar = klassOvanfor(kandidater, rad);
    for (const visar of [
      (k, c) => k.personer.some(p => p.pdgaNumber && texter(c, true).includes(String(p.pdgaNumber))),
      (k, c) => harRatingen(c, k)
    ]) {
      if (kvar.length < 2) break;
      const traff = kvar.filter(k => celler.some(c => visar(k, c)));
      if (traff.length) kvar = traff;
    }
    return kvar.length === 1 ? kvar[0] : null;
  }

  // Arrangören väljer om en lagtävling visar lagnamnet eller spelarnas namn, en rad
  // per spelare. I det andra fallet ska våra värden stå mitt för rätt spelare.
  function koppla(rad, traffar, perNamn) {
    const kandidater = [...new Set(traffar.flatMap(t => perNamn.get(t.namn)))];
    // Lottade par: spelarna är anmälda var för sig men delar rad i resultatet
    if ([RESULTAT, ROND, STATS].some(s => s.test(location.pathname)) && !kandidater.some(k => k.lag)) {
      const synlig = traffar.find(t => textRuta(t.el)) || traffar[0];
      const cell = egna(rad).find(c => c.contains(synlig.el));
      const rader = [...cell.querySelectorAll(synlig.el.tagName)].filter(el => textRuta(el) && !el.querySelector(el.tagName));
      if (rader.length > 1) {
        const valda = rader.map(el => {
          const namn = traffar.find(t => t.el === el)?.namn;
          return namn ? valjRad(perNamn.get(namn), rad) : null;
        });
        const personer = valda.map(v => v?.personer[0] || { okand: true });
        return { data: { lag: true, namn: '', klass: [], alla: personer, personer }, linjer: rader, lagSyns: true };
      }
    }
    const poang = k => traffar.filter(t => t.namn === k.namn || k.alla.some(p => p.namn === t.namn)).length;
    const mest = Math.max(...kandidater.map(poang));
    const data = valjRad(kandidater.filter(k => poang(k) === mest), rad);
    if (!data?.lag) return { data };

    const spelare = traffar.filter(t => data.alla.some(p => p.namn === t.namn) && textRuta(t.el));
    if (spelare.length === 0 || (spelare.length === 1 && spelare[0].namn === data.namn && data.alla.length > 1)) {
      return { data: { ...data, personer: [...data.personer] } };
    }
    // Rader i samma cell som vi inte känner igen, t.ex. ett nytt namn, får en tom plats
    const cell = egna(rad).find(c => c.contains(spelare[0].el));
    const kanda = new Set(spelare.map(t => t.el));
    const rader = [...cell.querySelectorAll(spelare[0].el.tagName)]
      .filter(el => kanda.has(el) || (textRuta(el) && !el.querySelector(el.tagName) && synligText(el) !== data.namn));
    const lagSyns = traffar.some(t => t.namn === data.namn && textRuta(t.el));
    const kvar = [...data.alla];
    const personer = rader.map(el => {
      const namn = traffar.find(t => t.el === el)?.namn;
      const i = kvar.findIndex(p => p.namn === namn);
      return i < 0 ? { okand: true } : kvar.splice(i, 1)[0];
    });
    return { data: { ...data, personer }, linjer: rader, lagSyns };
  }

  // Var texten faktiskt syns (null om cellen är tom eller dold)
  function textRuta(el) {
    if (!el) return null;
    let ruta = null;
    const noder = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (noder.nextNode()) {
      if (!noder.currentNode.data.trim() || svavar(noder.currentNode)) continue;
      const r = document.createRange();
      r.selectNodeContents(noder.currentNode);
      const b = r.getBoundingClientRect();
      if (b.width === 0) continue;
      ruta = ruta ? { left: Math.min(ruta.left, b.left), right: Math.max(ruta.right, b.right),
                      top: Math.min(ruta.top, b.top), bottom: Math.max(ruta.bottom, b.bottom) }
                  : { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
    }
    return ruta;
  }

  // Tjing har två tabeller: en smal (placering, namn, klass, valbar kolumn)
  // och en bred med egna rubriker. Ta reda på vilken det är och vilken cell
  // våra kolumner ska stå direkt efter.
  function lasTabell(rader) {
    const forsta = rader[0].rad;
    const huvud  = forsta.parentElement.previousElementSibling;
    const antal  = Math.max(...rader.map(r => egna(r.rad).length));
    const synlig = [], klassTraff = [], ratingTraff = [];
    for (let i = 0; i < antal; i++) {
      synlig[i] = rader.some(r => textRuta(egna(r.rad)[i]));
      klassTraff[i] = ratingTraff[i] = 0;
      rader.forEach(({ rad, data }) => {
        const cell = egna(rad)[i];
        if (!data || !textRuta(cell)) return;   // Tjing har dolda kolumner kvar i sidan
        if (data.klass.includes(synligText(cell))) klassTraff[i]++;
        if (harRatingen(cell, data)) ratingTraff[i]++;
      });
    }
    const basta = lista => (Math.max(...lista) > 0 ? lista.indexOf(Math.max(...lista)) : -1);
    const rating = basta(ratingTraff);
    const rubriker = huvud ? egnaRubriker(huvud).filter(textRuta) : [];
    const bred   = rubriker.length >= 3 || (rubriker.length === 2 && rating < 0);
    const klass  = basta(klassTraff);
    const namn   = egna(forsta).findIndex(c => c.contains(rader[0].p));
    let ankare;
    if (bred) ankare = rating > namn ? rating : klass;
    else ankare = synlig.slice(0, synlig.lastIndexOf(true)).lastIndexOf(true);
    if (ankare <= namn) ankare = namn + 1;
    const harRating = rating > namn || (!bred && !!huvud && egnaRubriker(huvud).some(r => textRuta(r) && /^\W*(tjing|pdga)\s*$/i.test(synligText(r))));
    return { visar: visadRating(huvud, bred), huvud, bred, namn, klass, ankare, nasta: synlig.indexOf(true, ankare + 1), harRating,
             rating, fore: synlig.slice(0, Math.max(0, rating)).lastIndexOf(true) };
  }

  // Tjings egen ratingkolumn döljs när den ratingen inte är vald, eller när bara lagnamnen
  // syns. Känner vi inte säkert igen både rubriken och värdena rör vi ingenting: Tjing
  // ändrar ibland utseende, och då är det bättre att visa för mycket än att dölja fel sak.
  const arRating = r => textRuta(r) && /^\W*(tjing|pdga)\s*$/i.test(synligText(r));
  function skaDoljas(visar, utanNamn) {
    return !!visar && (utanNamn || !val[visar + 'Rating'] || felOrdning(visar));
  }

  // Är en skillnad vald står ratingarna i samma ordning som den räknas: Tjing−PDGA ger Tjing först.
  // Tjings egen kolumn står alltid före våra. Blir ordningen fel ritar vi båda och döljer deras.
  function valdaKolumner() {
    const valda = KOLUMNER.filter(k => val[k.id]);
    const a = valda.findIndex(k => k.rating === 'pdga'), t = valda.findIndex(k => k.rating === 'tjing');
    if (val.skillnadOmvand && a >= 0 && t >= 0) [valda[a], valda[t]] = [valda[t], valda[a]];
    return valda;
  }
  const felOrdning = visar => val.pdgaRating && val.tjingRating
    && ((val.skillnad && visar === 'tjing') || (val.skillnadOmvand && visar === 'pdga'));
  function doljRating(rader, t) {
    rader.forEach(r => dolj(egna(r.rad)[t.rating]));
    dolj(t.rubrik);
  }

  // Rubrikerna kan ligga direkt i rubrikraden eller i ett element för sig
  function egnaRubriker(huvud) {
    const barn = el => [...el.children].filter(c => !/\bxk-/.test(c.getAttribute('class') || ''));
    let lista = barn(huvud);
    for (let i = 0; i < 3; i++) {
      const synliga = lista.filter(textRuta);
      if (synliga.length !== 1 || barn(synliga[0]).filter(textRuta).length < 2) break;
      lista = barn(synliga[0]);
    }
    return lista;
  }

  // ---------- Rita ----------

  // Behållarna har egna elementtyper, så att Tjings regler för div och p inte träffar dem
  function skapa(typ, klass, text) {
    const el = document.createElement(typ);
    if (klass) el.className = klass;
    if (text != null) el.textContent = text;
    return el;
  }

  // En spelares värde. PDGA-rating länkar till ratingsidan på pdga.com, precis som Tjings egen.
  function varde(k, p) {
    const tal = k.tal(p), text = p.okand || tal == null ? '–' : k.visa(tal);
    const nr = String(p.pdgaNumber || '');
    if (k.rating !== 'pdga' || text === '–' || !/^\d+$/.test(nr)) return text;
    const a = skapa('a', 'xk-lank', text);
    a.href = `https://www.pdga.com/player/${nr}/details`;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    // Raden under kan öppna spelarkortet
    a.addEventListener('click', e => e.stopPropagation());
    return a;
  }

  // En enda rating: den första spelaren har, med ikonen som säger vilken det är
  function blandadRating(k, p) {
    const sort = k.foljd.find(r => p[r + 'Rating']);
    const tal = skapa('span', 'xk-tal', sort ? null : '–');
    if (!sort) return [tal];
    tal.append(varde(KOLUMNER.find(x => x.rating === sort), p));
    return [ikon(...R_IKON[sort]), tal];
  }

  // Hovringsrutan med båda ratingarna. Behövs bara där en enda av dem visas.
  const badaTal = p => `PDGA ${p.pdgaRating || '–'}, Tjing ${p.tjingRating || '–'}`;
  const medNamn = personer => personer.filter(p => !p.okand).map(p => `${p.namn || '–'}: ${badaTal(p)}`).join('\n');
  const tips = personer => (personer.length > 1 ? medNamn(personer) : personer.length && !personer[0].okand ? badaTal(personer[0]) : '');
  let tjingVisar = null;   // ratingen i Tjings egen kolumn, när den syns
  const badaSyns = kolumner => new Set([tjingVisar, ...kolumner.map(k => k.rating)].filter(Boolean)).size > 1;
  // Visas bara Tjings egen kolumn får den samma ruta
  function tipsa(cell, personer) {
    const text = cell && !cell.title && tips(personer || []);
    if (!text) return;
    cell.title = text;
    cell.dataset.xkTips = '';
  }
  const slappTips = () => document.querySelectorAll('[data-xk-tips]').forEach(e => { e.removeAttribute('title'); delete e.dataset.xkTips; });
  // Talen under namnen tar emot musen för rutans skull. Klicket ska ändå nå det som ligger under.
  document.addEventListener('click', e => {
    const tal = e.isTrusted && e.target.closest?.('.xk-ist .xk-del, .xk-under .xk-del');
    if (!tal || e.target.closest('a')) return;
    const under = document.elementsFromPoint(e.clientX, e.clientY).find(x => !x.closest('.xk-ist, .xk-under'));
    if (!under) return;
    e.stopPropagation();
    under.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY }));
  }, true);

  function byggCeller(data, kolumner) {
    const holder = skapa('xk-celler', 'xk-celler'), bada = badaSyns(kolumner);
    kolumner.forEach(k => {
      const cell = skapa('div', 'xk-cell' + (k.lagsnitt ? ' xk-snitt' : k.blandad ? ' xk-blandad' : k.text ? ' xk-text' : ''));
      cell.style.width = k.bredd + 'px';
      if (k.lagsnitt && data?.personer.length) {
        cell.append(snittDelar(kolumnSnitt(k, data.personer), skapa('span', 'xk-varde'), k.ikon === 'blandat'));
      } else if (!data?.utanNamn) {
        (data?.personer || []).forEach(p => {
          const rad = skapa('span', 'xk-varde');
          if (k.blandad && !p.okand) rad.append(...blandadRating(k, p));
          else rad.append(p.okand ? '\u00a0' : varde(k, p));
          if (k.text && p.klubb) rad.title = p.klubb;
          cell.append(rad);
        });
      }
      if (k.lagsnitt && data?.personer.length) cell.title = snittRubrik(kolumnSnitt(k, data.personer)) + '\n' + medNamn(data.personer);
      else if (!k.text && !bada && data && !data.utanNamn && tips(data.personer)) cell.title = tips(data.personer);
      holder.append(cell);
    });
    return holder;
  }

  // Ändrar Tjings egna element, men minns vad som stod där innan
  const original = new WeakMap();

  function satt(el, stil, varde) {
    const minne = original.get(el) || { transition: el.style.getPropertyValue('transition') };
    el.style.setProperty('transition', 'none');
    if (!(stil in minne)) minne[stil] = el.style.getPropertyValue(stil);
    original.set(el, minne);
    el.dataset.xk = '';
    el.style.setProperty(stil, varde);
  }

  // Allt vi har ändrat, eller bara vissa element
  function aterstall(bara = null) {
    const andrade = [...(bara || document.querySelectorAll('[data-xk]'))].map(el => [el, original.get(el) || {}]);
    const tillbaka = (el, stil, varde) => (varde ? el.style.setProperty(stil, varde) : el.style.removeProperty(stil));
    andrade.forEach(([el, minne]) => {
      Object.keys(minne).filter(s => s !== 'transition').forEach(s => tillbaka(el, s, minne[s]));
      original.delete(el);
      delete el.dataset.xk;
    });
    if (!bara) document.querySelectorAll('[data-xk-nr]').forEach(el => delete el.dataset.xkNr);
    if (!bara) document.querySelectorAll('[data-xk-titel]').forEach(el => { el.removeAttribute('title'); delete el.dataset.xkTitel; });
    // Låt återställningen slå igenom innan Tjings övergångar slås på igen, annars
    // mäter vi mitt i en animation och tror att synlig text är dold
    if (andrade.length) document.body.offsetWidth;
    andrade.forEach(([el, minne]) => { getComputedStyle(el).opacity; tillbaka(el, 'transition', minne.transition); });
  }

  function rensa() {
    document.querySelectorAll('.xk-celler, .xk-namnlista, .xk-lagnamn, .xk-under, .xk-rubriker, .xk-nav, .xk-etikett, .xk-grupp, .xk-klubbrad').forEach(e => e.remove());
    rensaRond();
    aterstall();
  }

  // Syns inte våra kolumner skrivs en ledtråd i konsolen, en gång per lista
  function felsok(post) {
    if (post.felsokt || post.felsoker || post.rader.length === 0) return;
    post.felsoker = setTimeout(() => {
      post.felsoker = null;
      const varde = document.querySelector('.xk-varde');
      if (post.felsokt || document.querySelector('.xk-nav') || (varde && textRuta(varde))) return;
      post.felsokt = true;
      const namn = post.rader[0].namn || post.rader[0].personer[0]?.namn;
      if (!namn) return;
      let el = [...document.querySelectorAll('body *')].filter(e => e.textContent.includes(namn)).pop();
      while (el?.parentElement && !(el.previousElementSibling && el.children.length > 1 && el.children[0].children.length > 1)) el = el.parentElement;
      const kod = e => (e ? e.outerHTML.slice(0, 2500) : 'saknas');
      console.warn('[Rating+ for Tjing] Kolumnen syns inte. ' + [
        `Hämtade: ${post.rader.length}. Ritade: ${document.querySelectorAll('.xk-celler').length}. Fönster: ${innerWidth}.`,
        `RUBRIK: ${kod(el?.previousElementSibling)}`, `RAD: ${kod(el?.children[0])}`].join('\n'));
    }, 4000);
  }

  let ritar = false;
  function rita() {
    ritar = true;
    // Raderna återställs och ritas om i samma steg. Utan det här tror webbläsaren att
    // innehållet ovanför har flyttats och skrollar sidan för att kompensera.
    const rot = document.documentElement;
    const x = scrollX, y = scrollY;
    const ankring = rot.style.getPropertyValue('overflow-anchor');
    rot.style.setProperty('overflow-anchor', 'none');
    tabeller = null;
    klistrade.clear();
    flikar?.fasta?.forEach(el => el.style.setProperty('transition', 'none'));   // annars mäts de mitt i en glidning
    flikar = null;
    hogstaLager = 1;
    tjingVisar = null;
    slappTips();
    try {
      ritaOm();
      if (tabeller) {
        if (val.fastRubrik) fastRubriker(tabeller.huvuden);
        lyftMenyer(tabeller.rader[0]?.rad.parentElement);
      } else {
        aterstall(ramen);
      }
      // Utan fast rubrikrad, och på sidor utan lista, tas menyerna om hand för sig
      if (val.doljMenyer && !flikar && TAVLING.test(location.pathname)) {
        slappRaden();
        if (flikar) {
          lyftMenyer(flikar.block, flikar.lager || 20);   // över kartor och annat på sidan
          mattTopp();
          foljMenyn();
        }
      }
      if (flikar) {
        flikar.block.offsetWidth;   // först på plats, sedan övergången, annars blinkar de när sidan ritas om
        flikar.block.style.setProperty('transition', 'transform .2s');
        flikar.fasta?.forEach(el => el.style.setProperty('transition', 'top .2s'));
      }
      kortOverst();
    } catch (e) {
      console.warn('[Rating+ for Tjing]', e);
      rensa();
    } finally {
      document.body.offsetHeight;
      if (scrollX !== x || scrollY !== y) scrollTo({ left: x, top: y, behavior: 'instant' });
      if (ankring) rot.style.setProperty('overflow-anchor', ankring);
      else rot.style.removeProperty('overflow-anchor');
      observator.takeRecords();   // våra egna ändringar ska inte väcka oss igen
      ritar = false;
      setTimeout(kollaRond, 60);   // bytte Tjing innehåll mitt under ritningen syns det här
    }
  }

  function ritaOm() {
    const stats = location.pathname.match(STATS);
    if (stats) { ritaStats(stats[1]); return; }
    if (HAL.test(location.pathname)) {
      rensa();
      if (val.fastRubrik) fastTabeller(hittaRubrikrader());
      return;
    }
    const grupper = location.pathname.match(GRUPPER);
    if (grupper) { ritaGrupper(grupper[1]); return; }
    document.querySelectorAll('.xk-grupp').forEach(e => e.remove());
    const resultat = location.pathname.match(RESULTAT);
    const rond = location.pathname.match(ROND);
    const m = resultat || rond || location.pathname.match(SIDA);
    // Resultatsidans adress säger inte om det är en lagtävling, men menyn gör det
    const iMenyn = del => !!document.querySelector(`a[href*="/event/${m?.[1]}/${del}"]`);
    if ((resultat || rond) && !iMenyn('teams') && !iMenyn('players')) { rensa(); return; }
    const lagsida = resultat || rond ? iMenyn('teams') : m?.[2].toLowerCase() === 'teams';
    const valbara = lag => valdaKolumner().filter(k => !k.lagsnitt || lag);
    const valda = valbara(lagsida || !!resultat).filter(k => !k.text);
    const visaNamn = lagsida && val.namn !== 'tjing';
    if (!m) { rensa(); return; }

    const sida = { eventId: m[1], lag: lagsida, status: resultat || rond || m[3] === 'confirmed' ? 'ACCEPTED' : 'PENDING' };
    const post = farsk(sida);
    const alder = Date.now() - post.tid;
    if (!post.rader) return;

    const perNamn = efterNamn(post.rader);

    const rader = [];
    svavande = [];
    const klara = new Map();
    hittaNamn(perNamn).forEach((namn, el) => {
      const rad = hittaRad(el);
      if (rad) klara.set(rad, [...(klara.get(rad) || []), { el, namn }]);
    });
    klara.forEach((traffar, rad) => {
      const cell = egna(rad).find(c => c.contains(traffar[0].el));
      cell?.querySelectorAll('div, section, aside').forEach(el => {
        if (/absolute|fixed/.test(getComputedStyle(el).position) && !el.contains(traffar[0].el)) svavande.push(el);
      });
    });
    klara.forEach((alla, rad) => {
      const traffar = alla.filter(t => !svavar(t.el));
      if (traffar.length) rader.push({ rad, p: traffar[0].el, ...koppla(rad, traffar, perNamn) });
    });
    if (rond) { ritaRond(rader); return; }
    // Syns bara lagnamnet går det inte att se vems rating det är. Då visas lagets snitt men
    // inte spelarnas. Gäller det alla rader tas kolumnerna bort helt.
    if (!visaNamn) rader.forEach(r => { if (r.data?.lag && !r.linjer) r.data.utanNamn = true; });
    const medData = rader.filter(r => r.data);
    const utanNamn = medData.length > 0 && medData.every(r => r.data.utanNamn);
    const synliga = kolumner => (utanNamn ? kolumner.filter(k => k.lagsnitt) : kolumner);
    if (resultat) { ritaResultat(sida, rader, synliga(valbara(lagsida || rader.some(r => r.linjer))), visaNamn, utanNamn); return; }
    felsok(post);
    if (rader.length === 0) return;

    tabellYta = rader[0].rad.parentElement.parentElement;

    // Rader som saknas i datan, t.ex. någon som just anmält sig: håll kolumnerna i linje
    const okanda = [...rader[0].rad.parentElement.children].filter(r => !klara.has(r) && egna(r).length === egna(rader[0].rad).length);
    okanda.forEach(rad => rader.push({ rad, data: null }));
    if (okanda.length && alder > OMFORSOK) ladda(sida, post);

    // Mät alltid Tjings ursprungliga layout, utan våra förskjutningar.
    // Allt sker i samma steg, så inget hinner blinka till.
    aterstall();
    const tabell = lasTabell(rader);
    tabeller = { huvuden: [tabell.huvud], rader };
    if (skaDoljas(tabell.visar, utanNamn) && tabell.huvud) {
      tabell.rubrik = egnaRubriker(tabell.huvud).find(arRating);
      tabell.dold = !!tabell.rubrik && (tabell.bred ? tabell.rating > tabell.namn && tabell.fore >= tabell.namn : tabell.harRating);
    }
    // Lägg till den rating som saknas, inte den som Tjing redan visar
    const saknade = synliga(valda).filter(k => !k.rating || k.rating !== tabell.visar || (tabell.dold && felOrdning(tabell.visar)));
    // Här är det meningen att inget extra syns, så då behövs ingen ledtråd i konsolen
    if (saknade.length === 0 || (!tabell.bred && innerWidth < 1000)) post.felsokt = true;
    // Lag med bara lagnamn: samma ordning som Tjings siffror, lägst först och de utan rating sist
    const falt = tabell.visar === 'pdga' ? 'pdgaRating' : 'tjingRating';
    rader.filter(r => !r.linjer).forEach(r => r.data?.personer.sort((a, b) => (a[falt] || Infinity) - (b[falt] || Infinity) || 0));
    if (saknade.length === 0 && (tabell.bred || !tabell.dold)) {
      egenSida = -1;
      sortering = null;
      rensa();
      if (visaNamn) ritaNamn(rader, tabell);
      if (tabell.dold) doljRating(rader, tabell);
      if (!tabell.bred) klubbrader(rader);
      if (!tabell.dold && tabell.visar) tipsaKolumn(rader, r => [egna(r.rad)[tabell.bred ? tabell.rating : tabell.nasta]]);
      return;
    }
    tjingVisar = tabell.bred && !tabell.dold ? tabell.visar : null;
    if (tabell.bred && tjingVisar && !saknade.some(k => k.rating)) tipsaKolumn(rader, r => [egna(r.rad)[tabell.rating]]);
    const kolumner = saknade.map(k => (tabell.bred ? { ...k, bredd: rubrikBredd(k, tabell.huvud) } : k));
    if (sortering && (sortering.eventId !== sida.eventId || !kolumner.some(k => k.id === sortering.id))) sortering = null;
    aktuelltEvent = sida.eventId;
    if (tabell.huvud) {
      lyssnaPaRubriker(tabell.huvud);
      lasVridning(tabell.huvud);
    }
    if (sortering) sortera(rader, tabell, kolumner.find(k => k.id === sortering.id));
    if (visaNamn) ritaNamn(rader, tabell);
    else document.querySelectorAll('.xk-namnlista, .xk-lagnamn').forEach(e => e.remove());
    if (tabell.bred) {
      document.querySelectorAll('.xk-nav, .xk-etikett').forEach(e => e.remove());
      placera(rader, tabell, kolumner);
    } else {
      document.querySelectorAll('.xk-rubriker').forEach(e => e.remove());
      bladdra(rader, tabell, kolumner);
    }
    klubbrader(tabell.bred ? [] : rader);
  }

  const tipsaKolumn = (rader, celler) => rader.forEach(r => { if (r.data && !r.data.utanNamn) celler(r).forEach(c => tipsa(c, r.data.personer)); });

  // PDGA-numret, om det är valt och Tjing inte redan visar det på raden
  const egetNummer = (rad, personer) => (val.listNummer && !egna(rad).some(c => personer.some(p => p.pdgaNumber && synligText(c) === String(p.pdgaNumber))) ? pdgaNummer(personer) : '');

  // Klubben med liten text under namnet, där det inte finns plats för en egen kolumn. Namnet flyttas
  // upp så att raden behåller sin höjd. Går inte det får raden växa. Gäller spelare, inte lag.
  // PDGA-numret skrivs inte här: Players har en egen kolumn för det, även på mobilen.
  function klubbrader(rader) {
    const kvar = new Set();
    rader.forEach(r => {
      const person = !r.data?.lag && r.data?.personer[0], namn = person && r.p && textRuta(r.p);
      if (!namn) return;
      const klubb = val.klubb && person.klubb && !egna(r.rad).some(c => synligText(c) === person.klubb) ? person.klubb : '';
      if (!klubb) return;
      let el = r.rad.querySelector(':scope > .xk-klubbrad');
      if (!el || el.textContent !== klubb) {
        el?.remove();
        el = skapa('xk-klubbrad', 'xk-klubbrad', klubb);
        el.title = klubb;
        r.rad.insertBefore(el, egna(r.rad).pop());
      }
      kvar.add(el);
      if (getComputedStyle(r.rad).position === 'static') satt(r.rad, 'position', 'relative');
      el.style.fontFamily = getComputedStyle(textElement(r.p)).fontFamily;
      const ruta = r.rad.getBoundingClientRect(), celler = egna(r.rad);
      const nasta = celler.slice(celler.findIndex(c => c.contains(r.p)) + 1)
        .filter(c => getComputedStyle(c).opacity !== '0').map(textRuta).filter(b => b && b.left > namn.left).map(b => b.left);
      const egen = r.rad.querySelector(':scope > .xk-celler'), egenRuta = egen && textRuta(egen);
      let topp = namn.bottom - ruta.top;
      if (ruta.height >= namn.bottom - namn.top + 20 && getComputedStyle(r.p).position === 'static') {
        satt(r.p, 'position', 'relative');
        satt(r.p, 'top', '-7px');
        // Tjings lådor runt namnet klipper det som flyttas upp. De får växa uppåt utan att något annat rör sig.
        const lador = synsHel(r.p, r.rad, false) ? [] : klippare(r.p.parentElement, r.rad);
        const lagen = () => [...egna(r.rad), ...r.rad.querySelectorAll('img, svg, p')].map(e => Math.round(e.getBoundingClientRect().top)).join();
        const fore = lagen();
        lador.forEach(e => {
          const stil = getComputedStyle(e), upp = parseFloat(stil.paddingTop), ut = parseFloat(stil.marginTop), hojd = stil.boxSizing === 'border-box' ? e.getBoundingClientRect().height : 0;
          satt(e, 'padding-top', upp + 8 + 'px');
          satt(e, 'margin-top', ut - 8 + 'px');
          if (hojd && e.getBoundingClientRect().height < hojd + 7) satt(e, 'height', hojd + 8 + 'px');
        });
        const sammaPlats = lagen().split(',').every((y, i) => Math.abs(y - fore.split(',')[i]) <= 1 || lador.includes(egna(r.rad)[i]));
        if (sammaPlats && synsHel(r.p, r.rad, false)) topp -= 8;
        else aterstall([r.p, ...lador]);
      }
      if (egen) egen.style.bottom = '';
      if (topp + 16 > ruta.height) {
        satt(r.rad, 'box-sizing', 'border-box');
        const extra = Math.ceil(topp + 20 - ruta.height);
        if (egen) egen.style.bottom = extra + 'px';   // ratingen står kvar i höjd med namnet
        satt(r.rad, 'padding-bottom', parseFloat(getComputedStyle(r.rad).paddingBottom) + extra + 'px');
        satt(r.rad, 'min-height', ruta.height + extra + 'px');
      }
      el.style.left = Math.round(namn.left - ruta.left) + 'px';
      el.style.top = Math.round(topp) + 'px';
      el.style.width = Math.max(40, Math.floor(Math.min(ruta.right, egenRuta?.left ?? Infinity, ...nasta) - 10 - namn.left)) + 'px';
    });
    document.querySelectorAll('.xk-klubbrad').forEach(el => { if (!kvar.has(el)) el.remove(); });
  }

  // ---------- Resultatsidan ----------

  // En tabell per klass, med Tjings kolumner högerställda och gott om plats i mitten.
  // Ryms inte våra kolumner där, som på mobilen, hamnar värdena på en egen rad under namnet.
  // ---------- Grupper ----------

  // Varje spelare står med för- och efternamn på var sin rad och klassen uppe till höger
  // på kortet. Tjing visar ingen rating här, så vi lägger den under klassen.
  function hittaGruppspelare() {
    const spelare = [...document.querySelectorAll('p')].flatMap(p => {
      const ruta = p.parentElement, rader = egna(ruta);
      if (rader.length !== 2 || rader[0] !== p || rader[1].tagName !== 'P' || !ruta.previousElementSibling) return [];
      const namn = normalisera(`${p.textContent} ${rader[1].textContent}`);
      return namn ? [{ ruta, efternamn: rader[1], namn }] : [];
    });
    const namnrader = new Set(spelare.flatMap(s => egna(s.ruta)));
    // Kortet är det närmaste elementet med någon mer text än spelarnas namn. Den texten är
    // klassen, som arrangören kan ha döpt till vad som helst. Finns det flera är det inget kort.
    return spelare.flatMap(s => {
      const kort = hittaKort(s.efternamn, namnrader);
      return kort ? [{ ...s, ...kort }] : [];
    });
  }

  function hittaKort(namnEl, namnrader) {
    for (let kort = namnEl.parentElement, i = 0; kort && i < 7; i++, kort = kort.parentElement) {
      const ovriga = [...kort.querySelectorAll('p')].filter(q => !namnrader.has(q) && normalisera(q.textContent));
      if (!ovriga.length) continue;
      const a = ovriga[0].getBoundingClientRect(), b = namnEl.getBoundingClientRect();
      const arKlass = ovriga.length === 1 && a.left > b.left && a.top < b.bottom && a.bottom > kort.getBoundingClientRect().top;
      return arKlass ? { kort, klass: ovriga[0] } : null;
    }
    return null;
  }

  // Kort där Tjing bara visar lagets namn
  function hittaGrupplag(rader) {
    const perNamn = new Map();
    rader.filter(r => r.namn && r.personer.length).forEach(r => perNamn.set(r.namn, [...(perNamn.get(r.namn) || []), r]));
    return [...document.querySelectorAll('p')].flatMap(p => {
      const lika = perNamn.get(normalisera(p.textContent));
      const kort = lika && textRuta(p) && hittaKort(p, new Set([p]));
      if (!kort) return [];
      const kod = normalisera(kort.klass.textContent).toLowerCase();
      const iKlassen = lika.filter(r => r.klass.some(k => k.toLowerCase() === kod));
      const lag = lika.length === 1 ? lika[0] : iKlassen.length === 1 ? iKlassen[0] : null;
      return lag ? [{ namn: p, lag, ...kort }] : [];
    });
  }

  // Lika bred plats för alla ratingtal, så att ikoner och siffror står i raka kolumner.
  // Mäts i em, så att den stämmer oavsett textstorlek.
  function talbredd(mall, personer) {
    const stil = getComputedStyle(textElement(mall));
    duk.font = `${stil.fontStyle} ${stil.fontWeight} 100px ${stil.fontFamily}`;
    const tal = new Set(personer.flatMap(p => [p.pdgaRating, p.tjingRating]).filter(Boolean).map(String));
    return (Math.max(0, ...[...tal].map(t => duk.measureText(t).width)) / 100 + 0.02).toFixed(3) + 'em';
  }

  // En persons rating i grupperna: PDGA, annars Tjing, eller tvärtom
  const ordning = valet => (valet === 'tjing' ? ['tjing', 'pdga'] : ['pdga', 'tjing']);
  // På kort med lagets snitt följer spelarna samma val som snittet, så att siffrorna alltid
  // stämmer med varandra. Sätts i ritaGrupper.
  let gruppFoljd = ['pdga', 'tjing'];
  // Till höger på kortet: PDGA-numret och ratingen, det som är valt av dem
  const visaTillHoger = () => val.grupper !== 'ingen' || val.gruppNummer;
  function gruppRating(p, till) {
    const nummer = val.gruppNummer && p.pdgaNumber ? [skapa('span', 'xk-nr', '#' + p.pdgaNumber)] : [];
    if (val.grupper === 'ingen') { till.append(...nummer); return; }
    const sort = gruppFoljd.find(r => p[r + 'Rating']);
    const del = skapa('span', 'xk-del'), tal = skapa('span', 'xk-tal', sort ? null : '–');
    if (sort) {
      del.append(ikon(...R_IKON[sort]));
      tal.append(varde(KOLUMNER.find(k => k.rating === sort), p));
    }
    del.append(tal);
    del.prepend(...nummer);   // på samma textrad som ratingen
    till.append(del);
    till.title = badaTal(p);
  }

  // Byter bara ut elementet om något har ändrats
  function laggIKort(kort, nytt, nummer, fore = null, lager = true) {
    nytt.dataset.nr = nummer;
    const el = kort.querySelector(`:scope > .xk-grupp[data-nr="${nummer}"]`);
    if (getComputedStyle(kort).position === 'static') satt(kort, 'position', 'relative');
    // Ratingen hålls inne i kortet, annars lägger den sig över Register now. Inte i statistiken:
    // där öppnas Tjings spelarkort inne i raden och måste kunna lägga sig över raderna under.
    if (lager) satt(kort, 'isolation', 'isolate');
    const utanStil = e => e.innerHTML.replace(/ style="[^"]*"/g, '');
    if (el && el.className === nytt.className && utanStil(el) === utanStil(nytt) && el.title === nytt.title) return el;
    el?.remove();
    kort.insertBefore(nytt, fore);
    return nytt;
  }

  // Under klassen, i höjd med namnets rad
  function placeraUnderKlass(el, kort, klass, rad) {
    const ruta = kort.getBoundingClientRect(), k = klass.getBoundingClientRect();
    el.style.right = Math.round(ruta.right - k.right) + 'px';
    el.style.top = Math.round(rad.top - ruta.top) + 'px';
    el.style.height = Math.round(rad.bottom - rad.top) + 'px';
  }

  // Snitt där varje spelare räknas med den första rating hen har. sort säger vad det bygger på.
  function blandatSnitt(personer, foljd) {
    const visade = personer.map(p => ({ r: foljd.find(r => p[r + 'Rating']), p })).filter(v => v.r);
    const sorter = new Set(visade.map(v => v.r));
    return {
      medel: visade.length ? Math.round(visade.reduce((a, v) => a + v.p[v.r + 'Rating'], 0) / visade.length) : null,
      sort: sorter.size > 1 ? 'blandat' : [...sorter][0],
      // Den som flest spelare räknas med först. Är det lika många gäller ordningen i valet.
      sorter: foljd.filter(r => sorter.has(r)).sort((a, b) => visade.filter(v => v.r === b).length - visade.filter(v => v.r === a).length),
      saknas: visade.length < personer.length
    };
  }

  // Ikon, tal och asterisk om någon i laget saknar rating.
  // Ikonen behövs inte när kolumnens rubrik redan säger allt.
  function snittDelar({ medel, sort, saknas }, till, medIkon = true) {
    if (medIkon && medel != null) till.append(ikon(...R_IKON[sort]));
    const tal = skapa('span', 'xk-tal', medel == null ? '–' : String(medel));
    if (medel != null && saknas) tal.append(skapa('span', 'xk-stjarna', '*'));
    till.append(tal);
    return till;
  }

  const snittFoljd = () => KOLUMNER.find(k => k.id === LISTSNITT[gruppsnittVal(val)]).foljd;
  const medSnitt = () => val.gruppsnitt;
  const kolumnSnitt = (k, personer) => blandatSnitt(personer, k.foljd);

  // Vad snittet bygger på, i bubblan när man hovrar
  const snittRubrik = ({ sorter }) => oversatt(sorter.length
    ? 'Snitt av ' + sorter.map(r => (r === 'pdga' ? 'PDGA' : 'Tjing')).join(' och ') : 'Snitt');

  function gruppSnitt(personer, till) {
    const s = blandatSnitt(personer, snittFoljd());
    till.append(snittDelar(s, skapa('span', 'xk-del')));
    till.title = snittRubrik(s) + '\n' + personer.map(p => `${p.namn || '–'}: PDGA ${p.pdgaRating || '–'}, Tjing ${p.tjingRating || '–'}`).join('\n');
  }

  // Har kortets ram en fast höjd får den växa med kortet
  function vaxRam(kort) {
    for (let ram = kort.parentElement, inuti = kort, i = 0; ram && i < 2; i++, inuti = ram, ram = ram.parentElement) {
      if (ram.getBoundingClientRect().bottom < inuti.getBoundingClientRect().bottom - 1) satt(ram, 'height', 'auto');
    }
  }

  // Kort där Tjing visar spelarna: en rad ovanför dem med lagnamnet och lagets snitt
  function lagradOver(kort, medlemmar, personer, rader) {
    if (medlemmar.length < 2) return null;
    const namn = medlemmar.map(m => m.namn);
    const lag = val.namn === 'bada' && rader.find(r => r.lag && r.namn && namn.every(n => r.alla.some(p => p.namn === n)));
    // Lagnamn som bara räknar upp spelarnas hela namn säger inget nytt
    const lagnamn = lag && !namn.every(n => lag.namn.includes(n)) ? lag.namn : '';
    if (!lagnamn && !medSnitt()) return null;
    const nytt = skapa('xk-grupp', 'xk-grupp xk-lagrubrik xk-flerrad');
    const text = skapa('span', 'xk-lagspelare', lagnamn || oversatt('Snitt'));
    nytt.append(text);
    if (medSnitt()) nytt.append(snittdel(personer.map((p, i) => ({ ...p, namn: namn[i] }))));
    const el = laggIKort(kort, nytt, 'lag');
    kopieraText(medlemmar[0].efternamn, el);
    const isidled = () => {
      const ruta = kort.getBoundingClientRect();
      el.style.left = Math.round(medlemmar[0].ruta.previousElementSibling.getBoundingClientRect().left - ruta.left) + 'px';
      el.style.right = Math.round(ruta.right - medlemmar[0].klass.getBoundingClientRect().right) + 'px';
    };
    // Långa lagnamn får flera rader, och kortet växer med dem
    isidled();
    satt(kort, 'box-sizing', 'border-box');
    satt(kort, 'padding-top', parseFloat(getComputedStyle(kort).paddingTop) + el.offsetHeight + 4 + 'px');
    satt(kort, 'height', 'auto');
    vaxRam(kort);
    return { el, placera: () => {
      const ruta = kort.getBoundingClientRect(), bild = medlemmar[0].ruta.previousElementSibling.getBoundingClientRect();
      isidled();
      el.style.top = Math.round(Math.min(bild.top, medlemmar[0].ruta.getBoundingClientRect().top) - el.offsetHeight - 4 - ruta.top) + 'px';
    } };
  }

  function snittdel(personer) {
    const tal = skapa('span', 'xk-lagtal');
    gruppSnitt(personer, tal);
    return tal;
  }

  function ritaGrupplag({ namn, lag, kort, klass }, nummer) {
    const ensam = val.namn === 'spelare';   // bara spelarna: lagnamnet döljs
    if (val.namn === 'tjing') {
      // Utan spelarnas namn finns bara snittet att visa
      if (!medSnitt()) return null;
      const nytt = skapa('xk-grupp', 'xk-grupp');
      gruppSnitt(lag.personer, nytt);
      const el = laggIKort(kort, nytt, nummer);
      kopieraText(namn, el);
      const k = klass.getBoundingClientRect();
      placeraUnderKlass(el, kort, klass, { top: k.bottom + 4, bottom: k.bottom + 24 });
      return el;
    }
    const nytt = skapa('xk-grupp', 'xk-grupp xk-laget');
    // Utan lagnamn står snittet på dess plats, som på korten där Tjing visar spelarna
    const topp = skapa('div', 'xk-lagrad xk-topprad');
    if (ensam) {
      if (medSnitt() && lag.personer.length > 1) topp.append(skapa('span', 'xk-lagspelare', oversatt('Snitt')), snittdel(lag.personer));
      nytt.append(topp);
    }
    lag.personer.forEach(p => {
      const rad = skapa('div', 'xk-lagrad'), tal = skapa('span', 'xk-lagtal');
      const spelare = skapa('span', 'xk-lagspelare', p.namn || '–');
      spelare.title = p.namn;
      gruppRating(p, tal);
      rad.append(spelare, tal);
      nytt.append(rad);
      if (gruppText(p)) {
        nytt.append(skapa('div', 'xk-lagklubb', gruppText(p)));
        nytt.lastElementChild.title = gruppText(p);
      }
    });
    if (!ensam && medSnitt() && lag.personer.length > 1) {
      // Alltid längst ner här, som en summering. Lagnamnet är Tjings eget och kan vara hur långt som helst.
      const rad = skapa('div', 'xk-lagrad xk-snittrad');
      rad.append(skapa('span', 'xk-lagspelare', oversatt('Snitt')), snittdel(lag.personer));
      nytt.append(rad);
    }
    const el = laggIKort(kort, nytt, nummer);
    kopieraText(namn, el);
    const fore = kort.getBoundingClientRect(), stil = getComputedStyle(kort);
    const rubrikslut = () => Math.max(ensam ? 0 : textRuta(namn).bottom, klass.getBoundingClientRect().bottom);
    const under = rubrikslut() - fore.top + 5;
    satt(kort, 'box-sizing', 'border-box');
    satt(kort, 'height', 'auto');
    satt(kort, 'min-height', Math.ceil(under + (nytt.querySelectorAll('.xk-lagrad').length - (ensam ? 1 : 0)) * GRUPPRAD + nytt.querySelectorAll('.xk-lagklubb').length * KLUBBRAD + (nytt.querySelector('.xk-snittrad') ? 5 : 0) + Math.max(8, parseFloat(stil.paddingBottom))) + 'px');
    vaxRam(kort);
    const ruta = kort.getBoundingClientRect(), text = textRuta(namn);
    el.style.left = Math.round(text.left - ruta.left) + 'px';
    el.style.right = Math.round(ruta.right - klass.getBoundingClientRect().right) + 'px';
    el.style.top = Math.round(rubrikslut() - ruta.top + 5) + 'px';
    if (ensam) {
      satt(namn, 'opacity', '0');
      const k = klass.getBoundingClientRect(), hojd = Math.round(rubrikslut() + 5 - k.top);
      el.style.top = Math.round(k.top - ruta.top) + 'px';
      el.firstElementChild.style.height = hojd + 'px';
    }
    return el;
  }
  const GRUPPRAD = 21;

  // Ett efternamn som inte får plats kortas till en rad
  function kortaEfternamn(s, upptaget) {
    const plats = s.klass.getBoundingClientRect().right - upptaget - s.efternamn.getBoundingClientRect().left;
    const text = synligText(s.efternamn), stil = getComputedStyle(s.efternamn);
    duk.font = `${stil.fontStyle} ${stil.fontWeight} ${stil.fontSize} ${stil.fontFamily}`;
    if (duk.measureText(text).width <= plats) return;
    satt(s.efternamn, 'max-width', Math.max(40, Math.floor(plats)) + 'px');
    satt(s.efternamn, 'overflow', 'hidden');
    satt(s.efternamn, 'text-overflow', 'ellipsis');
    satt(s.efternamn, 'white-space', 'nowrap');
    if (!s.efternamn.title) { s.efternamn.title = text; s.efternamn.dataset.xkTitel = ''; }
  }

  // Klubben i grupperna har ett eget val, oberoende av det för listor och rondresultat.
  const gruppText = p => (val.gruppKlubb && p.klubb) || '';

  // Den står på en egen rad under efternamnet. På kort med en spelare tas platsen av luften ovanför och
  // under, så att kortet behåller sin höjd. Annars växer kortet.
  const KLUBBRAD = 15, MITTEN = 7;   // MITTEN = så långt ner klass och rating flyttas för att stå mitt för de tre raderna
  const flyttaNer = (el, px) => {
    if (Math.abs(px) < 0.5) return;
    if (getComputedStyle(el).position === 'static') satt(el, 'position', 'relative');
    satt(el, 'top', (parseFloat(getComputedStyle(el).top) || 0) + px + 'px');
  };
  const mittI = el => { const b = el.getBoundingClientRect(); return (b.top + b.bottom) / 2; };
  function gorPlats(s, ensam) {
    const ram = () => s.kort.getBoundingClientRect().height, fore = ram();
    satt(s.efternamn, 'padding-bottom', parseFloat(getComputedStyle(s.efternamn).paddingBottom) + KLUBBRAD + 'px');
    // Luften kan ligga i kortet eller i ramen utanför det
    let vaxt = ram() - fore;
    for (let e = s.ruta, ute = 0; ensam && e && ute < 3 && vaxt > 0; e = e.parentElement) {
      if (e.contains(s.kort) && (ute++, e !== s.kort && egna(e).length > 1)) break;
      const stil = getComputedStyle(e), mindre = Math.min(vaxt / 2, Math.min(parseFloat(stil.paddingTop), parseFloat(stil.paddingBottom)) - 5);
      if (!(mindre > 0)) continue;
      ['padding-top', 'padding-bottom'].forEach(sida => satt(e, sida, parseFloat(getComputedStyle(e).getPropertyValue(sida)) - mindre + 'px'));
      vaxt -= 2 * mindre;
    }
    if (s.ruta.getBoundingClientRect().bottom > s.kort.getBoundingClientRect().bottom - 3) {
      satt(s.kort, 'box-sizing', 'border-box');
      satt(s.kort, 'min-height', fore + 'px');
      satt(s.kort, 'height', 'auto');
    }
    vaxRam(s.kort);
  }
  function klubbIKort(s, klubb, nummer) {
    let el = s.kort.querySelector(`:scope > .xk-klubbrad[data-nr="${nummer}"]`);
    if (!el || el.textContent !== klubb) {
      el?.remove();
      el = skapa('xk-klubbrad', 'xk-klubbrad', klubb);
      el.title = klubb;
      el.dataset.nr = nummer;
      s.kort.append(el);
    }
    if (getComputedStyle(s.kort).position === 'static') satt(s.kort, 'position', 'relative');
    el.style.fontFamily = getComputedStyle(textElement(s.efternamn)).fontFamily;
    return el;
  }
  function placeraKlubb(el, s, rating) {
    const ruta = s.kort.getBoundingClientRect(), namn = s.efternamn.getBoundingClientRect(), vanster = textRuta(s.efternamn).left;
    el.style.left = Math.round(vanster - ruta.left) + 'px';
    el.style.top = Math.round(namn.bottom - KLUBBRAD - ruta.top) + 'px';
    el.style.width = Math.floor((rating ? rating.getBoundingClientRect().left - 10 : s.klass.getBoundingClientRect().right) - vanster) + 'px';
  }

  // Rätt person, eller null om det inte går att avgöra vilken av flera namnar det är
  function gruppPerson(s, alla, rader) {
    const lagets = alla.filter(a => a.kort === s.kort).map(a => a.namn);
    const kod = normalisera(s.klass.textContent).toLowerCase();
    let kandidater = rader.flatMap(r => (r.lag ? r.alla : r.personer).filter(p => p.namn === s.namn).map(p => ({ p, r })));
    const entydig = () => new Set(kandidater.map(({ p }) => `${p.pdgaNumber}|${p.pdgaRating}|${p.tjingRating}`)).size <= 1;
    const smalna = test => {
      if (entydig()) return;
      const kvar = kandidater.filter(test);
      if (kvar.length) kandidater = kvar;
    };
    smalna(({ r }) => r.lag && lagets.every(n => r.alla.some(p => p.namn === n)));
    smalna(({ r }) => r.klass.some(k => k.toLowerCase() === kod));
    return kandidater.length && entydig() ? kandidater[0].p : null;
  }

  function ritaGrupper(eventId) {
    const lag = !!document.querySelector(`a[href*="/event/${eventId}/teams"]`);
    // Tre val som är oberoende av varandra: spelarnas rating, lagets snitt och namnen
    const visaRating = val.grupper !== 'ingen';
    if (!visaRating && !medSnitt() && !val.gruppKlubb && !val.gruppNummer && !(lag && val.namn !== 'tjing')) { rensa(); return; }
    if (!lag && !document.querySelector(`a[href*="/event/${eventId}/players"]`)) { rensa(); return; }
    const post = farsk({ eventId, lag, status: 'ACCEPTED' });
    if (!post.rader) return;
    aterstall();
    svavande = [];
    const spelare = hittaGruppspelare();
    const lagkort = lag ? hittaGrupplag(post.rader).filter(l => !spelare.some(s => s.kort === l.kort)) : [];
    const personer = spelare.map(s => gruppPerson(s, spelare, post.rader) || {});
    const mall = spelare[0]?.efternamn || lagkort[0]?.namn;
    const kort = new Map();
    spelare.forEach((s, i) => kort.set(s.kort, [...(kort.get(s.kort) || []), i]));
    const lagen = [...lagkort.map(l => l.lag.personer), ...[...kort.values()].map(nr => nr.map(i => personer[i]))];
    const bredd = mall && talbredd(mall, [...lagen.flat(), ...lagen.map(l => ({ pdgaRating: blandatSnitt(l, snittFoljd()).medel }))]);
    const kvar = new Set();
    const flera = lagkort.length > 0 || [...kort.values()].some(nr => nr.length > 1);
    gruppFoljd = flera && medSnitt() ? snittFoljd() : ordning(val.grupper);
    const extra = [...kort].map(([k, nr]) => lagradOver(k, nr.map(i => spelare[i]), nr.map(i => personer[i]), post.rader)).filter(Boolean);
    extra.forEach(({ el }) => kvar.add(el));
    const klubbar = spelare.map((s, i) => gruppText(personer[i]));
    const plats = s => kort.get(s.kort);
    const tillNamnet = s => s.klass.getBoundingClientRect().top - s.efternamn.getBoundingClientRect().top;
    spelare.forEach((s, i) => {
      if (klubbar[i]) kortaEfternamn(s, Math.max(64, s.klass.getBoundingClientRect().width + 14));
      // Tjing klipper nederkanten på g, j och y i förnamnet
      const fornamn = egna(s.ruta)[0];
      if (getComputedStyle(fornamn).overflowY !== 'visible') { satt(fornamn, 'padding-bottom', '4px'); satt(fornamn, 'margin-bottom', '-4px'); }
    });
    const avstand = spelare.map(tillNamnet);
    spelare.forEach((s, i) => { if (klubbar[i]) { gorPlats(s, plats(s).length === 1); } });
    // Bara namnen flyttas upp. Bilden, klassen och ratingen står mitt för dem.
    spelare.forEach((s, i) => {
      if (!klubbar[i]) return;
      flyttaNer(s.ruta.previousElementSibling, mittI(s.ruta) - mittI(s.ruta.previousElementSibling));
      if (plats(s)[0] === i) flyttaNer(s.klass, avstand[i] + MITTEN - tillNamnet(s));
    });
    const klubbrad = spelare.map((s, i) => klubbar[i] && klubbIKort(s, klubbar[i], plats(s).indexOf(i)));
    if (visaTillHoger()) spelare.map((s, i) => {
      const nytt = skapa('xk-grupp', 'xk-grupp');
      gruppRating(personer[i], nytt);
      // Läggs i kortet: Tjing klipper bort det som sticker ut utanför namnet
      const el = laggIKort(s.kort, nytt, spelare.filter(a => a.kort === s.kort).indexOf(s));
      kvar.add(el);
      el.style.setProperty('--xk-tal', bredd);
      kopieraText(s.efternamn, el);
      // Ett efternamn som inte får plats kortas till en rad
      kortaEfternamn(s, el.offsetWidth + 8);
      return el;
    }).forEach((el, i) => {
      const s = spelare[i];
      const b = s.efternamn.getBoundingClientRect();
      placeraUnderKlass(el, s.kort, s.klass, klubbar[i] ? { top: b.top + MITTEN, bottom: b.bottom - KLUBBRAD + MITTEN } : b);
    });
    extra.forEach(x => x.placera());
    klubbrad.forEach((el, i) => { if (el) placeraKlubb(el, spelare[i], spelare[i].kort.querySelector(`:scope > .xk-grupp[data-nr="${plats(spelare[i]).indexOf(i)}"]`)); });
    document.querySelectorAll('.xk-klubbrad').forEach(el => { if (!klubbrad.includes(el)) el.remove(); });
    lagkort.forEach(l => {
      const el = ritaGrupplag(l, 0);
      if (!el) return;
      el.style.setProperty('--xk-tal', bredd);
      kvar.add(el);
    });
    document.querySelectorAll('.xk-grupp').forEach(el => { if (!kvar.has(el)) el.remove(); });
    const alla = [...spelare, ...lagkort].map(x => x.kort);
    let yta = alla[0];
    while (yta && !alla.every(k => yta.contains(k))) yta = yta.parentElement;
    tabellYta = yta || null;
  }

  // Rubrikraden sitter kvar högst upp när man skrollar, tills nästa tabell tar över.
  // Överst ligger ibland Tjings meny, och på smala skärmar en rad med menyer som glider fram
  // när man skrollar uppåt och göms när man skrollar neråt. Raden fastnar under det som syns.
  const klistrade = new Set();

  const syns = farg => !/^(transparent|rgba\(.*, 0\))$/.test(farg);
  const malad = el => ['', '::before', '::after'].some(del => syns(getComputedStyle(el, del || null).backgroundColor));

  const tonad = el => ['', '::before', '::after'].some(del => /gradient/.test(getComputedStyle(el, del || null).backgroundImage));

  // Tjings menyrad på smala skärmar är målad med en toning, från vitt till genomskinligt, och
  // slutar en bit nedanför knapparna. När raden göms blir toningen kvar överst. Därför räknas
  // bara det som syns i raden, och rubrikraden läggs ovanpå toningen.
  function nederst(rad) {
    let nere = -Infinity;
    rad.querySelectorAll('*').forEach(el => {
      const s = getComputedStyle(el);
      if (s.visibility === 'hidden' || +s.opacity < 0.1) return;
      const text = [...el.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim());
      if (text || /^(svg|img|select|input|button)$/i.test(el.tagName) || malad(el) || (parseFloat(s.borderBottomWidth) && syns(s.borderBottomColor))) nere = Math.max(nere, el.getBoundingClientRect().bottom);
    });
    return Math.min(nere, rad.getBoundingClientRect().bottom);
  }

  function innehallNere(rad) {
    const nere = nederst(rad);
    // En smal rest av knapparna kan sticka ner när raden är gömd. Den täcker vi.
    return nere <= 12 ? 0 : Math.min(nere + 8, (nere - 12) * 2);
  }

  function menyhojd() {
    const bredd = Math.min(innerWidth * 0.6, [...klistrade][0]?.getBoundingClientRect().width * 0.9 || Infinity);   // mycket breda skärmar har listan i mitten
    let kant = 0, lager = 1, tat = true;   // tat: rubrikraden ligger dikt an mot det ovanför
    const efter = el => [...klistrade].some(h => h.parentElement?.contains(el) && el !== h.parentElement && h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
    for (let varv = 0; varv < 3; varv++) {
      const innan = kant;
      for (const traff of document.elementsFromPoint(innerWidth / 2, kant + 3)) {
        if ([...klistrade].some(h => h.contains(traff))) continue;
        if (efter(traff)) break;   // resten ligger bakom listan
        let rad = null, hogst = 1, synlig = true;
        for (let el = traff; el && el !== document.body; el = el.parentElement) {
          const s = getComputedStyle(el), b = el.getBoundingClientRect();
          if (+s.opacity < 0.1 || s.visibility === 'hidden') synlig = false;
          if (el === flikar?.block || (/fixed|sticky/.test(s.position) && b.top <= innan + 4 && b.height < 240 && b.width > bredd)) rad = el;
          if (rad) hogst = Math.max(hogst, +s.zIndex || 0);
        }
        if (!rad || !synlig) continue;
        // Är anmälan öppen följer raden med Shortcuts och Register now med under menyn på breda skärmar.
        // Den räknas alltid hel, så att menyn i den kan fällas ner över rubrikraden.
        const tackande = malad(rad) || (innerWidth >= 768 && tonad(rad));
        // Under en målad meny går rubrikraden in en punkt, annars blir det en glipa när webbläsaren är zoomad
        const nere = tackande ? Math.max(0, Math.floor(rad.getBoundingClientRect().bottom) - 1) : Math.round(innehallNere(rad));
        if (nere > kant) { kant = nere; tat = tackande; }
        if (!tackande) lager = Math.max(lager, hogst + 1);
      }
      if (kant === innan) break;
    }
    // Tar det som ligger överst halva skärmen får rubrikraden följa med listan i stället
    if (kant > innerHeight / 2) return { kant: -200, lager: 1, tat: false };
    return { kant, lager, tat };
  }

  // Läget står i en variabel på html, som vi inte bevakar, så att skrollning inte ritar om listan
  let topp = '', dikt = null, lage = null, foljer = 0, foljTill = 0;

  // Rubrikraden har rundade hörn, och där skulle listan bakom synas när den sitter fast
  // Bara raden som sitter fast lyfts, annars kan en rad längre ner lägga sig över Register now.
  function rakaHorn() {
    const byt = [];
    klistrade.forEach(h => {
      const topp = h.getBoundingClientRect().top;
      const vill = {
        '--xk-horn': dikt !== null && Math.abs(topp - dikt) < 1 ? '0px' : '',
        '--xk-lyft': lage && topp < lage.kant + 2 ? String(lage.lager) : ''
      };
      Object.entries(vill).forEach(([namn, varde]) => { if (h.style.getPropertyValue(namn) !== varde) byt.push([h, namn, varde]); });
    });
    if (!byt.length) return;
    if (observator.takeRecords().length && !ritar) planera();
    byt.forEach(([h, namn, varde]) => (varde ? h.style.setProperty(namn, varde) : h.style.removeProperty(namn)));
    observator.takeRecords();   // vår egen ändring
  }

  // På breda skärmar är det bara flikarna som får ligga kvar. Allt annat ovanför listan följer med
  // sidan, hur Tjing än har byggt det. Det kan ligga en bit ner, under platsen för menyn.
  function slappOvriga() {
    if (!flikar) return;
    const lista = klistrade.size ? [...klistrade] : [flikar.block], traffar = new Set();
    for (let y = 3; y < Math.min(260, innerHeight); y += 32) document.elementsFromPoint(innerWidth / 2, y).forEach(el => traffar.add(el));
    traffar.forEach(traff => {
      if (traff.closest('[role="dialog"]') || flikar.block.contains(traff)) return;
      for (let el = traff; el && el !== document.body; el = el.parentElement) {
        if (!/fixed|sticky/.test(getComputedStyle(el).position) || el.getBoundingClientRect().height >= 240) continue;
        if (!lista.every(h => el.compareDocumentPosition(h) === Node.DOCUMENT_POSITION_FOLLOWING)) continue;
        if (observator.takeRecords().length && !ritar) planera();
        slapp(el, 'relative');
        observator.takeRecords();   // vår egen ändring
      }
    });
  }

  function mattTopp() {
    slappOvriga();
    const { kant, lager, tat } = menyhojd();
    dikt = tat ? kant : null;
    lage = { kant, lager };
    if (`${kant} ${lager}` === topp) return false;
    topp = `${kant} ${lager}`;
    document.documentElement.style.setProperty('--xk-topp', kant + 'px');
    return true;
  }

  // Menyn glider, så vi följer den en stund efter varje skrollning
  function foljMenyn() {
    if (!klistrade.size && !flikar) return;
    foljTill = performance.now() + 500;
    if (foljer) return;
    const steg = () => {
      if (mattTopp()) foljTill = Math.max(foljTill, performance.now() + 200);
      rakaHorn();
      foljer = performance.now() < foljTill && (klistrade.size || flikar) ? requestAnimationFrame(steg) : 0;
    };
    foljer = requestAnimationFrame(steg);
  }

  const farg = el => !/^(transparent|rgba\(.*, 0\))$/.test(getComputedStyle(el).backgroundColor);

  function fastTabeller(huvuden) {
    const forsta = huvuden[0]?.nextElementSibling;
    if (forsta) tabeller = { huvuden, rader: [{ rad: forsta.firstElementChild || forsta }] };
  }

  // Utan uppgifter om spelarna: en färgad rad med en lika bred lista direkt under sig, eller
  // först i en låda där de andra raderna ligger under varandra
  function hittaRubrikrader() {
    return [...document.querySelectorAll('div, section, header')].filter(el => {
      let nasta = el.nextElementSibling;
      if (!nasta || !el.textContent.trim()) return false;
      const syns = x => x.getClientRects().length > 0;   // Tjing har dolda rader kvar på smala skärmar
      while (nasta && !syns(nasta)) nasta = nasta.nextElementSibling;
      if (!nasta) return false;
      const a = el.getBoundingClientRect(), n = nasta.getBoundingClientRect();
      if (a.height < 28 || a.height > 90 || a.width < innerWidth * 0.5 || Math.abs(a.width - n.width) > 4 || n.top < a.bottom - 2 || n.top > a.bottom + 50) return false;
      const iLada = el.parentElement.firstElementChild === el && el.parentElement.children.length > 3;
      const staplade = rader => {
        const r = [...rader].filter(syns).slice(0, 3).map(x => x.getBoundingClientRect());
        return r.length > 1 && r.every((x, i) => x.width > n.width * 0.9 && x.height < 220 && (!i || x.top >= r[i - 1].bottom - 2));
      };
      return (staplade(nasta.children) || (iLada && staplade([...el.parentElement.children].slice(1)))) && farg(el);
    });
  }

  // På breda skärmar låter Tjing sin meny ligga kvar överst, och är anmälan öppen även raden med
  // Shortcuts och Register now. Med valet Göm menyer får de följa med sidan upp, så att listan får
  // plats. Flikarna (Home, Results, Players ...) glider i stället fram när man skrollar uppåt.
  // Smala skärmar har valmenyerna där, och dem sköter Tjing.
  let flikar = null;
  const ramen = new Set();   // det vi har ändrat ovanför listan

  function slapp(el, lage) {
    ramen.add(el);
    satt(el, 'position', lage);
    if (lage === 'relative') satt(el, 'top', 'auto');
    ['position', 'top'].forEach(stil => el.style.setProperty(stil, el.style.getPropertyValue(stil), 'important'));
  }

  function slappRaden() {
    flikar = null;
    ramen.clear();
    if (innerWidth < 768) return;
    const lank = 'a[href*="/event/"]', huvud = [...klistrade][0];
    let block = null;
    for (let el = huvud?.parentElement, i = 0; !block && el && el !== document.body && i < 8; el = el.parentElement, i++) {
      for (let s = el.previousElementSibling; s && !block; s = s.previousElementSibling) if (s.matches(lank) || s.querySelector(lank)) block = s;
    }
    // Utan lista: menyn med tävlingens länkar, eller lådan runt den, som har sidans innehåll efter sig
    if (!huvud) {
      block = [...document.querySelectorAll('nav')].find(nav => nav.querySelector(`a[href*="${location.pathname.split('/').slice(0, 3).join('/')}/"]`)) || null;
      while (block && !block.nextElementSibling?.getClientRects().length) block = block.parentElement === document.body ? null : block.parentElement;
    }
    if (!block) return;
    let menyn = 0;
    // Tjings meny ligger fast redan från början. Raden med Shortcuts släpps när den lägger sig överst.
    document.querySelectorAll('nav').forEach(nav => {
      for (let el = nav; el && el !== document.body && !(huvud && el.contains(huvud)) && !el.contains(block); el = el.parentElement) {
        const lage = getComputedStyle(el).position;
        const hojd = el.getBoundingClientRect().height;
        if (!/fixed|sticky/.test(lage) || hojd >= 160) continue;
        menyn = Math.max(menyn, hojd);
        slapp(el, lage === 'fixed' ? 'absolute' : 'relative');
      }
    });
    if (!block.nextElementSibling) return;
    // Flikarna kan ligga i samma låda som tävlingens namn, och ha tomt utrymme under sig.
    // Lådan fastnar så högt upp att bara flikarna syns, och det tomma blir marginal i stället.
    const rad = block.matches('nav') ? block : block.querySelector('nav') || block;
    const b = block.getBoundingClientRect(), r = rad.getBoundingClientRect(), slut = nederst(rad), hojd = Math.round(slut - r.top);
    if (hojd < 20 || hojd > 120) return;
    const luft = Math.max(0, b.bottom - slut);
    ramen.add(block).add(rad);
    flikar = { block, hojd, avstand: block.nextElementSibling.getBoundingClientRect().top - slut };
    if (luft > 1) {
      satt(block, 'margin-bottom', parseFloat(getComputedStyle(block).marginBottom) + luft + 'px');
      // Alla mått är tagna innan något ändras
      new Map([[rad, r], [block, b]]).forEach((a, el) => {
        satt(el, 'box-sizing', 'border-box');
        satt(el, 'padding-bottom', '0px');
        satt(el, 'height', a.height - (a.bottom - slut) + 'px');
      });
    }
    const sidan = getComputedStyle(document.body).backgroundColor;
    satt(block, 'position', 'sticky');
    satt(block, 'top', Math.round(b.top - r.top) + 'px');
    if (!farg(block)) satt(block, 'background-color', syns(sidan) ? sidan : '#fff');
    satt(block, 'transform', 'var(--xk-flikar, none)');
    if (menyn) flyttaFasta(block, menyn);
    visaFlikar();
  }

  // Tjing har egna fasta delar, till exempel rubrikraden över hålen i en rond. De är inställda på
  // att ligga under menyn. När den är borta flyttas de upp lika mycket, eller till under flikarna.
  function flyttaFasta(block, menyn) {
    flikar.fasta = [...block.parentElement.querySelectorAll('*')].filter(el => {
      if (block.contains(el) || klistrade.has(el) || !(block.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) return false;
      const s = getComputedStyle(el), topp = parseFloat(s.top);
      if (s.position !== 'sticky' || !(topp >= 30 && topp < 300)) return false;
      flikar.lager = Math.max(flikar.lager || 20, (+s.zIndex || 0) + 1);
      ramen.add(el);
      satt(el, 'top', `calc(${topp - menyn}px + var(--xk-ner, 0px))`);
      el.style.setProperty('top', el.style.top, 'important');
      return true;
    });
  }

  // Neråt göms flikarna, en liten bit uppåt tar fram dem. På sin vanliga plats syns de alltid.
  let senastY = 0, vande = 0, gomda = false;
  function visaFlikar() {
    if (!flikar) return;
    if (!ritar) {   // under en omritning kan sidan flytta sig en kort stund, och det är inte skrollning
      const y = Math.max(0, scrollY);
      if ((y > senastY) !== (senastY > vande)) vande = senastY;   // här vände skrollningen
      if (y - vande > 4) gomda = true;
      else if (vande - y > 12) gomda = false;
      senastY = y;
    }
    const forbi = flikar.block.nextElementSibling?.getBoundingClientRect().top - flikar.avstand < 0;
    document.documentElement.style.setProperty('--xk-ner', (gomda && forbi ? 0 : flikar.hojd) + 'px');
    document.documentElement.style.setProperty('--xk-flikar', gomda && forbi ? `translateY(-${flikar.hojd + 2}px)` : 'none');
  }

  function fastRubriker(huvuden) {
    const dold = /^hidden$/, synlig = /^(visible|clip)$/;
    huvuden.forEach(huvud => {
      if (!huvud || !farg(huvud)) return;   // utan egen färg skulle raderna synas igenom
      const klippta = [];
      for (let el = huvud.parentElement; el && el !== document.documentElement; el = el.parentElement) {
        const s = getComputedStyle(el), x = s.overflowX, y = s.overflowY;
        if (synlig.test(x) && synlig.test(y)) continue;
        // Sidans egen skrollning ligger ofta på body
        const rot = getComputedStyle(document.documentElement);
        if (el === document.body && synlig.test(rot.overflowX) && synlig.test(rot.overflowY)) continue;
        // En låda som själv går att skrolla får vara, men en som bara klipper hindrar inte i onödan
        const klipper = dold.test(x) && dold.test(y);
        if (!klipper && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)) return;
        klippta.push(el);
      }
      klippta.forEach(el => satt(el, 'overflow', 'clip'));
      satt(huvud, 'position', 'sticky');
      satt(huvud, 'top', 'var(--xk-topp, 0px)');
      satt(huvud, 'z-index', 'var(--xk-lyft, auto)');
      ['border-top-left-radius', 'border-top-right-radius'].forEach(horn => satt(huvud, horn, `var(--xk-horn, ${getComputedStyle(huvud).getPropertyValue(horn)})`));
      klistrade.add(huvud);
    });
    if (val.doljMenyer) slappRaden();
    mattTopp();
    rakaHorn();
    foljMenyn();
  }

  // Raderna har position: relative för våra värden, och ritas då ovanpå Tjings menyer för rond
  // och klass när de fälls ner. Därför lyfts det som ligger före första tabellen, till och med flikarna och Shortcuts.
  // Det som står längre upp på sidan läggs överst, så att en meny täcker allt under sig.
  let hogstaLager = 1;
  function lyftMenyer(start, fran = 1) {
    const flik = 'a[href*="/event/"]';
    let lager = fran, klar = false;   // rubrikraderna ligger på 1
    if (fran > 1) satt(start, 'z-index', String(lager));
    for (let el = start, i = 0; !klar && el && el !== document.body && i < 8; el = el.parentElement, i++) {
      for (let s = el.previousElementSibling; s; s = s.previousElementSibling) {
        if (klistrade.has(s)) continue;
        klar = klar || s.matches(flik) || !!s.querySelector(flik);
        const stil = getComputedStyle(s);
        // Har Tjing gett den en egen plats räcker det om den redan ligger över resten
        const egen = stil.zIndex === 'auto' ? 0 : +stil.zIndex;
        if (egen < 0) continue;
        if (egen > lager) { lager = egen; continue; }
        if (stil.position === 'static') satt(s, 'position', 'relative');
        satt(s, 'z-index', String(++lager));
      }
    }
    hogstaLager = Math.max(hogstaLager, lager);
  }

  // Tjings spelarkort öppnas inne i en rad och kan gå både neråt och uppåt. Våra lager får aldrig hamna över det.
  const oppnaKort = rad => [...rad.querySelectorAll('div, section, aside')].filter(e => e.offsetHeight > 120 && e.offsetWidth > 120
    && !/\bxk-/.test(e.className) && /absolute|fixed/.test(getComputedStyle(e).position));
  function kortOverst() {
    const rader = new Set([...document.querySelectorAll('.xk-grupp')].map(e => e.parentElement));
    tabeller?.huvuden?.forEach(h => [...(h?.nextElementSibling?.children || [])].forEach(r => rader.add(r)));
    const mal = Math.max(hogstaLager, flikar?.lager || 0) + 1;
    const eget = s => s.transform !== 'none' || s.isolation === 'isolate' || (s.zIndex !== 'auto' && s.position !== 'static') || +s.opacity < 1;
    rader.forEach(rad => {
      if (!rad?.isConnected) return;
      const kort = oppnaKort(rad)[0];
      if (!kort) return;
      const fast = [];
      for (let e = kort.parentElement; e && e !== rad.parentElement; e = e.parentElement) if (eget(getComputedStyle(e))) fast.push(e);
      if (!(+getComputedStyle(kort).zIndex >= mal)) fast.push(kort);
      if (!fast.length) return;
      // Även listan runt om, om vi har gett den ett lager
      for (let e = rad.parentElement; e && e !== document.body; e = e.parentElement) if ('xk' in e.dataset && e.style.zIndex) fast.push(e);
      fast.forEach(e => {
        if (getComputedStyle(e).position === 'static') satt(e, 'position', 'relative');
        satt(e, 'z-index', String(mal));
      });
    });
  }

  // Alla anmälda per namn, både lagens och spelarnas
  function efterNamn(rader) {
    const perNamn = new Map();
    rader.forEach(r => new Set([r.namn, ...r.alla.map(p => p.namn)]).forEach(namn => {
      if (namn) perNamn.set(namn, [...(perNamn.get(namn) || []), r]);
    }));
    return perNamn;
  }

  // ---------- En rond ----------

  const rensaRond = () => document.querySelectorAll('xk-rond, xk-info').forEach(e => e.remove());

  // Rating som i menyn "Rating vid namnet". Ett lag får sitt snitt.
  function rondRating(personer, valet) {
    const foljder = { bada: [['pdga'], ['tjing']], baraPdga: [['pdga']], baraTjing: [['tjing']] }[valet] || [ordning(valet)];
    return foljder.map(foljd => {
      const snitt = blandatSnitt(personer, foljd);
      const del = skapa('span', 'xk-del');
      if (snitt.medel == null && foljd.length === 1) del.append(ikon(...R_IKON[foljd[0]]));
      return snittDelar(snitt, del);
    });
  }

  // Rating och klubb vid namnet, och allt om spelaren när raden är utfälld. Inget av det är
  // positionerat, så att Tjings fasta rubrikrad täcker det precis som namnen.
  // Hålen visas till höger i breda fönster och när telefonen ligger ner. Då fyller spelarna bara en del av bredden.
  function medHal(tabell) {
    const t = tabell.getBoundingClientRect();
    return t.width < innerWidth * 0.7 || [...tabell.parentElement.children].some(e => {
      const b = e.getBoundingClientRect();
      return e !== tabell && b.width > 0 && b.height > 40 && b.left >= t.right - 2 && b.top < t.bottom;
    });
  }

  // När telefonen vrids byter Tjing innehåll i flera steg. Stämmer det som ritades inte längre ritas det om.
  // avtryck = det som ritningen byggde på: läget, bredden och de utfällda rutorna.
  let ritadRond = null;
  let oppnade = new WeakSet();   // rader som var öppna vid förra ritningen
  const rondAvtryck = tabell => [medHal(tabell), Math.round(tabell.getBoundingClientRect().width), tabell.querySelectorAll('p').length].join();
  function kollaRond() {
    if (!ritadRond || !ROND.test(location.pathname)) return;
    const { tabell, avtryck, infon } = ritadRond;
    if (!tabell.isConnected || rondAvtryck(tabell) !== avtryck || infon.some(e => !e.isConnected)) planera();
  }

  function ritaRond(rader) {
    rensaRond();
    aterstall();
    ritadRond = null;
    if (rader.length === 0) return;
    const tabell = rader[0].rad.parentElement.parentElement;
    tabellYta = tabell;
    const bred = medHal(tabell);
    const hojder = new Map(rader.map(r => [r.rad, r.rad.getBoundingClientRect().height]));
    const oppna = rader.filter(r => r.data && arUtfalld(r));
    vidNamnen(rader, bred);
    // I en öppen rad står uppgifterna längre ner i stället för vid namnet
    oppna.forEach(({ rad }) => {
      rad.querySelectorAll('xk-rond').forEach(e => e.remove());
      aterstall([rad, ...rad.querySelectorAll('[data-xk]')].filter(e => 'xk' in e.dataset));
    });
    rader.forEach(r => { if (r.data) utfallt(r, bred, hojder.get(r.rad)); });
    // Första gången de visas glider de ner
    oppna.forEach(({ rad }) => {
      if (!oppnade.has(rad)) rad.querySelectorAll('xk-info').forEach(e => e.classList.add('xk-glid'));
    });
    oppnade = new WeakSet(oppna.map(r => r.rad));
    ritadRond = { tabell, avtryck: rondAvtryck(tabell), infon: [...tabell.querySelectorAll('xk-rond, xk-info')] };
  }

  // Lag på smal skärm: spelarna i en egen ruta under statistiken, två i bredd. Likt Tjings ruta för en
  // ensam spelare. Ger falskt om sidan inte ser ut som väntat, och då skrivs allt under namnen i stället.
  function lagruta(rutor, alla, uppgifter) {
    const kvar = [...alla], hittade = [];
    rutor.flatMap(c => [...c.querySelectorAll('p')]).forEach(el => {
      const i = kvar.findIndex(x => x.namn && x.namn === normalisera(el.textContent));
      if (i >= 0 && textRuta(el)) hittade.push({ el, person: kvar.splice(i, 1)[0] });
    });
    const ruta = rutor.find(c => hittade.length && c.contains(hittade[0].el));
    if (!ruta || !hittade.every(h => ruta.contains(h.el))) return false;
    let lada = hittade[0].el;
    while (lada !== ruta && !(hittade.every(h => lada.contains(h.el)) && [...lada.parentElement.children].some(e => e !== lada && textRuta(e)))) lada = lada.parentElement;
    if (lada === ruta || texter(lada).length !== hittade.length) return false;
    const statistik = [...lada.parentElement.children].filter(e => e !== lada && textRuta(e)).pop();
    if (!(lada.compareDocumentPosition(statistik) & Node.DOCUMENT_POSITION_FOLLOWING)) return false;
    // Samma färg och form som rutan med statistiken
    const gra = [statistik, ...statistik.querySelectorAll('*')].find(e => farg(e) && e.getBoundingClientRect().width > statistik.getBoundingClientRect().width * 0.8);
    const stil = getComputedStyle(gra || statistik);
    const info = skapa('xk-info', 'xk-lagruta');
    if (gra) {
      info.style.backgroundColor = stil.backgroundColor;
      info.style.borderRadius = stil.borderRadius;
      info.style.paddingLeft = info.style.paddingRight = Math.max(16, parseFloat(stil.paddingLeft) || 0) + 'px';
    }
    if (hittade.length === 1) info.style.gridTemplateColumns = '1fr';
    hittade.forEach(({ el, person }) => {
      const spelare = skapa('div', 'xk-medlem');
      spelare.append(skapa('div', 'xk-medlemsnamn', normalisera(el.textContent)), ...uppgifter(person));
      info.append(spelare);
    });
    info.style.fontFamily = getComputedStyle(hittade[0].el).fontFamily;
    statistik.after(info);
    viktigt(lada, 'display', 'none');
    const b = (gra || statistik).getBoundingClientRect(), i = info.getBoundingClientRect();
    if (Math.abs(b.left - i.left) > 1 || Math.abs(b.width - i.width) > 1) {
      info.style.width = b.width + 'px';
      info.style.marginLeft = b.left - i.left + 'px';
    }
    // Luften under statistiken hamnar under vår ruta i stället
    const luft = info.getBoundingClientRect().top - b.bottom;
    if (luft > 6 || luft < 2) info.style.marginTop = (parseFloat(getComputedStyle(info).marginTop) || 0) + 4 - luft + 'px';
    return true;
  }

  // Tjing klipper av det som sticker ut utanför namnet, i namnet självt eller i en låda runt det
  const klippare = (el, rot) => {
    const lista = [];
    for (let e = el; e && e !== rot; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.overflowX !== 'visible' || s.overflowY !== 'visible') lista.push(e);
    }
    return lista;
  };
  const viktigt = (el, stil, varde) => { satt(el, stil, varde); el.style.setProperty(stil, varde, 'important'); };

  const pdgaNummer = personer => personer.map(x => x.pdgaNumber && '#' + x.pdgaNumber).filter(Boolean).join(' / ');
  const textbredd = (text, el, storlek) => {
    duk.font = `400 ${storlek}px ${getComputedStyle(textElement(el)).fontFamily}`;
    return duk.measureText(text).width;
  };

  // Efter namnet, eller på en rad under det. I breda fönster väljs raden under, med mindre text, när
  // allt som är valt inte ryms efter namnen.
  function vidNamnen(rader, bred, under = !bred, prova = true) {
    if (val.rondRating === 'ingen' && !val.rondKlubb && !val.rondNummer) return;
    const delar = rader.filter(r => r.data).flatMap(r => {
      const cell = egna(r.rad).find(c => c.contains(r.p));
      const nasta = egna(r.rad).slice(egna(r.rad).indexOf(cell) + 1).find(textRuta), efter = textRuta(nasta);
      return (r.linjer || [r.p]).map((p, i) => ({ p, cell, nasta, efter, rad: r.rad, par: !!r.linjer, personer: r.linjer ? [r.data.personer[i]] : r.data.personer }));
    }).filter(d => d.efter && textRuta(d.p) && d.personer.length && !d.personer.some(x => x.okand));
    if (!delar.length) return;
    const forstaRaden = p => {
      const r = document.createRange();
      r.setStart(p, 0);
      r.setEndBefore(p.querySelector('xk-rond'));
      return r.getBoundingClientRect();
    };
    const mitt = b => (b.top + b.bottom) / 2;
    const slut = Math.min(...delar.map(d => d.efter.left)) - 12;
    const plats = talbredd(delar[0].p, delar.flatMap(d => d.personer));
    delar.forEach(d => {
      const namn = textRuta(d.p), pil = d.cell.querySelector('svg');
      d.vanster = namn.left;
      d.hoger = Math.max(namn.right, ...[...d.cell.querySelectorAll('svg')].map(s => s.getBoundingClientRect()).filter(b => b.left < slut).map(b => b.right)) + 12;
      // Ett avklippt namn: på smal skärm får det i stället två rader, så att resten ryms under
      d.klippare = klippare(d.p, d.rad);
      d.klippt = d.klippare.some(e => e.clientWidth && e.scrollWidth > e.clientWidth + 1);
      d.pil = pil && !d.p.contains(pil) ? pil : null;
      // Lottade par: pilen står mellan namnen, så raderna får sluta före den
      d.slut = d.par && under && d.pil ? Math.min(slut, d.pil.getBoundingClientRect().left - 8) : slut;
      if (d.par) d.pil = null;
      d.snett = d.pil ? mitt(d.pil.getBoundingClientRect()) - mitt(namn) : 0;
    });
    const hojd = Math.min(...rader.map(r => {
      const namn = textRuta(r.p), ut = r.p && egna(r.rad).map(c => c.getBoundingClientRect()).find(c => c.height && c.top >= namn.bottom - 1);
      return (ut ? ut.top : r.rad.getBoundingClientRect().bottom) - r.rad.getBoundingClientRect().top;
    }));
    // I stora fönster är raden 36 px. Då får raden under namnet luft och lite större text.
    const liten = bred && under, luftig = liten && hojd >= 33;
    const langstNr = Math.max(0, ...delar.map(d => textbredd(pdgaNummer(d.personer), d.nasta, luftig ? 11 : liten ? 10 : 12)));
    if (bred && !under && prova) {
      const ratingar = { ingen: 0, bada: 2 }[val.rondRating] ?? 1;
      const allt = ratingar * 58 + (val.rondNummer && langstNr ? langstNr + 12 : 0) + (val.rondKlubb && delar.some(d => d.personer.some(x => x.klubb)) ? 100 : 0);
      // Raden är 28 px på Tjing. Är den lägre än så går det inte in två rader text.
      if (hojd >= 26.5 && !delar.some(d => d.par) && delar.some(d => slut - d.hoger < allt)) {
        const fore = rader.map(r => r.rad.getBoundingClientRect().height);
        vidNamnen(rader, bred, true);
        if (rader.every((r, i) => r.rad.getBoundingClientRect().height <= fore[i] + 0.6)) return;
        rensaRond();
        aterstall();
        vidNamnen(rader, bred, false, false);
        return;
      }
    }
    const steg = luftig ? 13 : liten ? 11 : 15;
    delar.forEach(d => {
      if (d.klippt && bred) return;
      const el = d.el = skapa('xk-rond', under ? 'xk-nedan' + (liten ? ' xk-liten' : '') + (luftig ? ' xk-luftig' : '') : 'xk-vid');
      // Tjing har ett eget typsnitt för fet text. Samma som i kolumnen bredvid, alltså vanlig stil.
      el.style.setProperty('--xk-typ', getComputedStyle(textElement(d.nasta)).fontFamily);
      if (langstNr < 60) el.style.setProperty('--xk-nr', Math.ceil(langstNr) + 'px');
      el.style.setProperty('--xk-tal', plats);
      if (val.rondRating !== 'ingen') el.append(...rondRating(d.personer, val.rondRating));
      if (!d.personer.some(x => x.pdgaRating || x.tjingRating)) el.replaceChildren();
      const klubbar = [...new Set(d.personer.map(x => x.klubb).filter(Boolean))].join(' / ');
      const nummer = pdgaNummer(d.personer);
      if (val.rondNummer && nummer) el.append(skapa('span', 'xk-nr', nummer));
      if (val.rondKlubb && klubbar) el.append(skapa('span', 'xk-klubb', klubbar));
      if (!el.children.length) { d.el = null; return; }
      const enda = !['bada', 'ingen'].includes(val.rondRating);
      el.title = d.personer.map(x => [d.personer.length > 1 && x.namn, enda && badaTal(x), val.rondKlubb && x.klubb].filter(Boolean).join(', ')).join('\n');
      if (d.klippt) viktigt(d.p, 'white-space', 'normal');
      d.klippare.forEach(e => viktigt(e, 'overflow', 'visible'));
      // Pilen står kvar i höjd med namnet
      if (under && d.pil) satt(d.pil, 'margin-bottom', steg + 'px');
      if (liten) satt(d.p, 'line-height', luftig ? '19px' : '14px');
      d.p.append(el);
    });
    const ritade = delar.filter(d => d.el);
    if (!ritade.length) return;
    ritade.forEach(d => { d.siffror = [...d.el.querySelectorAll('.xk-del')].reduce((a, e) => a + e.getBoundingClientRect().width + 12, 0); });
    const siffror = Math.max(...ritade.map(d => d.siffror));
    const nr = Math.max(0, ...ritade.map(d => d.el.querySelector('.xk-nr')?.getBoundingClientRect().width || 0)) + 12;
    const medNr = siffror + (val.rondNummer ? nr : 0), behov = medNr + (val.rondKlubb ? 56 : 0);
    // Rak kolumn efter det längsta namnet som lämnar plats. Ännu längre namn får sitt direkt efter sig.
    const langst = plats => Math.max(0, ...ritade.filter(d => slut - d.hoger >= plats).map(d => d.hoger));
    const kolumn = langst(behov) || langst(medNr) || langst(siffror);
    ritade.forEach(d => {
      const x = !under ? Math.max(kolumn, d.hoger) : d.vanster, bredd = Math.floor(d.slut - x);
      if (bredd < 40) { d.el.remove(); d.el = null; return; }
      d.x = x;
      d.el.style.width = bredd + 'px';
      d.el.style.marginRight = -bredd + 'px';
    });
    const kvar = ritade.filter(d => d.el);
    // Har raden en fast höjd får den växa. Det går bara när hålen inte står bredvid.
    if (!bred) kvar.forEach(d => {
      for (let e = d.p; e !== d.rad.parentElement; e = e.parentElement) {
        if (d.p.getBoundingClientRect().bottom > e.getBoundingClientRect().bottom + 1) { satt(e, 'height', 'auto'); satt(e, 'max-height', 'none'); }
      }
    });
    if (under) kvar.filter(d => d.pil).map(d => [d, mitt(d.pil.getBoundingClientRect()) - mitt(forstaRaden(d.p)) - d.snett])
      .forEach(([d, av]) => satt(d.pil, 'margin-bottom', steg + 2 * av + 'px'));
    const fel = kvar.map(d => d.x - d.el.getBoundingClientRect().left);
    kvar.forEach((d, i) => {
      d.el.style.marginLeft = fel[i] + 'px';
      d.el.style.marginRight = -parseFloat(d.el.style.width) - fel[i] + 'px';
    });
  }

  // Långa namn i ett utfällt lag klipps av Tjing, och trycker dessutom kolumnerna bredvid åt höger.
  // Här får namnen sin fulla längd, rakt under lagnamnet, och kolumnerna står kvar.
  function rataUt(rad, p, rutor, alla) {
    const namn = rutor.flatMap(c => [...c.querySelectorAll('p')]).filter(e => textRuta(e) && alla.some(x => x.namn && x.namn === normalisera(e.textContent)));
    const ruta = rutor.find(c => namn.length && c.contains(namn[0]));
    if (!ruta) return;
    let kolumn = namn[0];
    while (kolumn.parentElement !== ruta && !(kolumn.nextElementSibling && namn.every(e => kolumn.contains(e)) && textRuta(kolumn.nextElementSibling))) kolumn = kolumn.parentElement;
    if (!namn.every(e => kolumn.contains(e))) return;
    const lada = kolumn.parentElement, ovriga = [...lada.children].filter(e => e !== kolumn && textRuta(e));
    const sist = egna(rad).filter(c => c !== ruta && textRuta(c)).pop(), varden = ovriga[ovriga.length - 1];
    const mitten = e => { const b = textRuta(e); return (b.left + b.right) / 2; };
    if (ovriga.length > 1 && sist && /flex/.test(getComputedStyle(lada).display)) {
      // Inget får växa eller krympa efter innehållet. Då går platsen att räkna ut exakt, och den blir
      // likadan varje gång listan ritas om: värdena mitt under lagets resultat, etiketterna strax före.
      const v = textRuta(varden), bredd = Math.ceil(v.right - v.left) + 16;
      satt(lada, 'justify-content', 'flex-start');
      [kolumn, ...ovriga].forEach(e => { satt(e, 'flex', '0 0 auto'); satt(e, 'min-width', '0px'); satt(e, 'box-sizing', 'border-box'); });
      satt(varden, 'width', bredd + 'px');
      satt(varden, 'padding-left', '0px');
      satt(varden, 'padding-right', '0px');
      satt(kolumn, 'width', '120px');
      satt(kolumn, 'width', Math.max(20, kolumn.getBoundingClientRect().width + mitten(sist) - mitten(varden)) + 'px');
    }
    // Tjing centrerar namnen. Här börjar alla där lagnamnet börjar.
    namn.forEach(e => {
      for (let a = e.parentElement; a && a !== lada; a = a.parentElement) {
        const stil = getComputedStyle(a);
        if (/flex/.test(stil.display)) satt(a, /column/.test(stil.flexDirection) ? 'align-items' : 'justify-content', 'flex-start');
        satt(a, 'text-align', 'left');
      }
      klippare(e, lada).forEach(k => viktigt(k, 'overflow', 'visible'));
      viktigt(e, 'white-space', 'nowrap');
      satt(e, 'text-align', 'left');
    });
    const vanster = textRuta(p).left, kant = Math.min(Infinity, ...ovriga.map(e => textRuta(e).left)) - 10;
    // Samma textstorlek på alla i laget
    for (const storlek of ['14px', '13px', '12px']) {
      const langst = Math.max(...namn.map(e => { const b = textRuta(e); return b.right - b.left; }));
      if (vanster + langst <= kant) break;
      namn.forEach(e => satt(e, 'font-size', storlek));
    }
    namn.forEach(e => {
      const indrag = vanster - textRuta(e).left;
      if (Math.abs(indrag) < 0.5) return;
      const grund = parseFloat(getComputedStyle(e).marginLeft) || 0;
      satt(e, 'margin-left', grund + indrag + 'px');
      // Flyttas texten inte lika mycket som marginalen räknas det om efter det som faktiskt hände
      const kvar = vanster - textRuta(e).left, del = 1 - kvar / indrag;
      if (Math.abs(kvar) >= 0.5 && del > 0.1) satt(e, 'margin-left', grund + indrag / del + 'px');
    });
    namn.forEach(e => {
      // Ett extremt långt namn: då klipps det strax före etiketterna
      if (textRuta(e).right <= kant) return;
      satt(e, 'width', Math.floor(kant - vanster) + 'px');
      satt(e, 'text-overflow', 'ellipsis');
      viktigt(e, 'overflow', 'hidden');
    });
  }

  // Cellerna efter namnet: poängen, och den utfällda rutan om raden är öppen
  const efterNamnet = (rad, p) => {
    const cell = egna(rad).find(c => c.contains(p));
    return egna(rad).filter(c => c !== cell && !(cell.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_PRECEDING));
  };
  // Tjing kan ha kvar rutan för det andra läget, stående eller liggande, dold i sidan. Bara den synliga gäller.
  const profillank = rutor => rutor.flatMap(c => [...c.querySelectorAll('a')])
    .find(a => (/\/user\//.test(a.getAttribute('href') || '') || /profile/i.test(a.textContent)) && textRuta(a));

  // Är raden öppen, med uppgifterna om spelarna längre ner?
  function arUtfalld({ rad, p, data }) {
    const rutor = efterNamnet(rad, p);
    if (data.personer.length === 1 && !data.lag) return !!profillank(rutor);
    return rutor.some(c => [...c.querySelectorAll('p')].some(e => data.alla.some(x => x.namn && x.namn === normalisera(e.textContent)) && textRuta(e)));
  }

  // Den grå rutan får växa fram till statistikens etiketter. Marginalen tar tillbaka bredden, så att
  // statistiken står kvar. Rör den sig ändå, eller växer rutan inte, blir allt som förut.
  function breddaRutan(gra, rad, rutor) {
    const etiketter = () => rutor.flatMap(c => [...c.querySelectorAll('p')]).filter(e => !gra.contains(e)).map(textRuta).filter(Boolean);
    const fore = gra.getBoundingClientRect();
    const hoger = etiketter().filter(o => o.top > fore.top - 2 && o.left > fore.right - 2).map(o => o.left);
    const extra = Math.floor(Math.min(...hoger) - 14 - fore.right);
    if (!Number.isFinite(extra) || extra < 8) return;
    const plats = () => etiketter().map(o => Math.round(o.left)).join();
    const innan = plats(), stil = getComputedStyle(gra);
    const marginal = (parseFloat(stil.marginRight) || 0) - extra;
    klippare(gra.parentElement, rad).forEach(e => viktigt(e, 'overflow', 'visible'));
    satt(gra, 'box-sizing', 'border-box');
    const runt = getComputedStyle(gra.parentElement);
    if (/flex/.test(runt.display) && !/column/.test(runt.flexDirection)) satt(gra, 'flex', '0 0 auto');
    satt(gra, 'max-width', 'none');
    satt(gra, 'margin-right', marginal + 'px');
    satt(gra, 'width', fore.width + extra + 'px');
    const efter = gra.getBoundingClientRect();
    if (plats() !== innan || Math.abs(efter.left - fore.left) > 1 || Math.abs(efter.width - fore.width - extra) > 1 || efter.height > fore.height + 1 || efter.bottom < Math.max(...etiketter().map(o => o.bottom)) - 2) aterstall([gra]);
  }

  // Syns hela texten, eller klipps den av någon låda runt om?
  function synsHel(el, rot, isidled = true) {
    const t = textRuta(el);
    if (!t) return false;
    for (let e = el; e && e !== rot; e = e.parentElement) {
      if (getComputedStyle(e).overflowX === 'visible' && getComputedStyle(e).overflowY === 'visible') continue;
      const b = e.getBoundingClientRect();
      if ((isidled && (t.right > b.right + 1.5 || t.left < b.left - 1.5)) || t.bottom > b.bottom + 3 || t.top < b.top - 3) return false;
    }
    return true;
  }

  // Länkarna på en rad, om de ryms med lite mindre text. Tjings lådor runt dem är smala och klipper, så de
  // får följa med i bredd. Syns inte alla länkar hela efteråt får de stå som Tjing hade dem.
  function lankarPaRad(lankar, gra, kant) {
    const delar = [...lankar.children], alla = [...lankar.querySelectorAll('*')];
    const ryms = () => delar.every((e, i) => synsHel(e, gra) && textRuta(e).right <= kant &&
      (!i || textRuta(e).left >= textRuta(delar[i - 1]).right - 1) && Math.abs(textRuta(e).top - textRuta(delar[0]).top) < 6);
    const kedja = [];
    for (let e = lankar; e !== gra && e; e = e.parentElement) kedja.push(e);
    const egna = new Map([...kedja, ...alla].map(e => [e, e.getAttribute('style')]));
    const angra = new Map([...egna.keys()].map(e => [e, original.has(e) ? { ...original.get(e) } : null]));
    alla.forEach(e => satt(e, 'white-space', 'nowrap'));
    if (!ryms()) {
      kedja.forEach(e => {
        satt(e, 'width', 'auto');
        satt(e, 'max-width', 'none');
        satt(e, 'min-width', '0px');
        satt(e, 'align-self', 'stretch');
        satt(e, 'flex-wrap', 'nowrap');
      });
      delar.forEach(e => { satt(e, 'flex', '0 0 auto'); satt(e, 'width', 'auto'); satt(e, 'max-width', 'none'); });
      [...new Set(alla.flatMap(e => klippare(e, gra)))].forEach(e => viktigt(e, 'overflow', 'visible'));
    }
    if (!ryms()) alla.forEach(e => satt(e, 'font-size', '12px'));
    if (ryms()) return;
    egna.forEach((stil, e) => {
      if (stil === null) e.removeAttribute('style'); else e.setAttribute('style', stil);
      const minne = angra.get(e);
      if (minne) original.set(e, minne); else { original.delete(e); delete e.dataset.xk; }
    });
  }

  // Den utfällda rutan. Tjing visar klubb, PDGA-nummer och rating bara på smal skärm, och för lag inte alls.
  function utfallt({ rad, p, data, linjer }, bred, fore) {
    const rutor = efterNamnet(rad, p);
    const nytt = [], agare = new Map();
    let gra = null;
    const uppgift = (etikett, ...delar) => {
      const el = skapa('span', 'xk-uppgift');
      if (etikett) el.append(skapa('span', 'xk-vad', oversatt(etikett) + ': '));
      el.append(...delar);
      return el;
    };
    // Samma val som vid namnet. Är den dold där visas PDGA, annars Tjing.
    const valet = val.rondRating === 'ingen' ? 'en' : val.rondRating;
    const medTjing = x => valet !== 'baraPdga' && (valet !== 'en' || !x.pdgaRating);
    const pdga = KOLUMNER.find(k => k.id === 'pdgaRating');
    const ruta = profillank(rutor);
    const ensam = data.personer.length === 1 && !data.lag ? data.personer[0] : null;
    if (ruta && ensam && textRuta(ruta)) {
      const lankar = ruta.parentElement, lada = lankar.parentElement;
      const info = skapa('xk-info', 'xk-spelarinfo');
      const egen = [...lada.children].find(e => e !== lankar && /PDGA/.test(synligText(e)));
      if (egen) {
        // Smal skärm: bara det som Tjing saknar
        if (!ensam.tjingRating || !medTjing(ensam)) return;
        info.append(uppgift('Tjing-rating', String(ensam.tjingRating)));
        kopieraText(egen, info);
        egen.after(info);
        return;
      }
      info.append(uppgift('Klubb', ensam.klubb || '–'));
      const rating = uppgift('PDGA', String(ensam.pdgaNumber || '–'), ' • ');
      rating.append(skapa('span', 'xk-vad', 'Rating: '), varde(pdga, ensam));
      info.append(rating);
      if (!medTjing(ensam)) rating.title = badaTal(ensam);
      if (medTjing(ensam)) info.append(uppgift('Tjing-rating', String(ensam.tjingRating || '–')));
      info.querySelector('.xk-uppgift').title = ensam.klubb || '';
      if (/flex/.test(getComputedStyle(lada).display)) {
        satt(lada, 'flex-direction', 'column');
        satt(lada, 'align-items', 'flex-start');
        satt(lada, 'justify-content', 'center');
      }
      lada.insertBefore(info, lankar);
      nytt.push(info);
      // Den grå rutan runt om, som kan ligga några lådor ut
      gra = lankar;
      while (gra !== rad && !farg(gra)) gra = gra.parentElement;
      if (gra === rad) gra = lada;
      else if (bred) breddaRutan(gra, rad, rutor);
      // Lådorna mellan den grå rutan och texten följer med i bredd
      for (let e = lada; bred && e !== gra && gra.contains(e); e = e.parentElement) {
        satt(e, 'width', 'auto');
        satt(e, 'max-width', 'none');
        satt(e, 'align-self', 'stretch');
        if (/flex/.test(getComputedStyle(e.parentElement).display)) satt(e, 'flex-grow', '1');
      }
      // I linje med placeringen ovanför, i stället för längst ut till vänster
      const plats = bred && textRuta(egna(rad).find(c => !c.contains(p) && textRuta(c)) || rad);
      if (plats) {
        const indrag = Math.round(plats.left - textRuta(info).left);
        if (indrag > 2 && indrag < 80) {
          satt(lada, 'box-sizing', 'border-box');
          satt(lada, 'padding-left', (parseFloat(getComputedStyle(lada).paddingLeft) || 0) + indrag + 'px');
        }
      }
      const inre = gra.getBoundingClientRect().right - Math.max(8, parseFloat(getComputedStyle(gra).paddingRight) || 0);
      info.style.maxWidth = Math.max(80, Math.floor(inre - info.getBoundingClientRect().left)) + 'px';
      lankarPaRad(lankar, gra, inre + 4);
      // Länkarna är viktigare än bredden: skulle någon ändå inte synas får rutan vara som Tjing gjorde den
      if (![...lankar.children].every(e => synsHel(e, rad))) {
        aterstall([gra, ...gra.querySelectorAll('[data-xk]')].filter(e => 'xk' in e.dataset));
        info.style.maxWidth = '100%';
      }
    } else {
      // Lag: under varje spelares namn
      const kvar = [...data.alla];
      const uppgifter = person => {
        const tal = uppgift('', ...rondRating([person], valet));
        if (valet !== 'bada') tal.title = badaTal(person);
        if (person.pdgaNumber) tal.append(skapa('span', 'xk-nr', '#' + person.pdgaNumber));
        return [tal, ...(person.klubb ? [skapa('span', 'xk-klubb', person.klubb)] : [])];
      };
      if (!bred && lagruta(rutor, data.alla, uppgifter)) return;
      if (bred) rataUt(rad, p, rutor, data.alla);
      rutor.flatMap(c => [...c.querySelectorAll('p')]).forEach(el => {
        const i = kvar.findIndex(x => x.namn && x.namn === normalisera(el.textContent));
        if (i < 0 || !textRuta(el)) return;
        const person = kvar.splice(i, 1)[0];
        const info = skapa('xk-info', 'xk-laginfo');
        info.append(...uppgifter(person));
        info.title = person.klubb || '';
        el.append(info);
        agare.set(info, el);
        nytt.push(info);
      });
    }
    if (!bred || !nytt.length) return;
    // Hela bredden fram till Tjings etiketter
    const ovriga = rutor.flatMap(c => [...c.querySelectorAll('p')]).filter(e => !e.querySelector('xk-info')).map(textRuta).filter(Boolean);
    agare.forEach((namn, e) => {
      const n = textRuta(namn), kant = Math.min(...ovriga.filter(o => o.left > n.left + 40).map(o => o.left));
      if (Number.isFinite(kant)) e.style.width = Math.floor(kant - n.left - 12) + 'px';
    });
    // Raden får inte bli högre än hålen bredvid
    const vaxer = () => rad.getBoundingClientRect().height > fore + 1;
    if (gra) for (const luft of ['12px', '6px']) if (vaxer()) ['padding-top', 'padding-bottom'].forEach(s => satt(gra, s, luft));
    if (vaxer()) nytt.forEach(e => e.classList.add('xk-tat'));
    if (!vaxer()) return;
    // Många spelare: mindre namn, med rating och klubb på en enda rad under
    agare.forEach((namn, e) => {
      e.classList.add('xk-tatast');
      if (parseFloat(getComputedStyle(namn).fontSize) > 13) satt(namn, 'font-size', '13px');
      satt(namn, 'line-height', '15px');
    });
    if (vaxer()) agare.forEach((namn, e) => { satt(namn, 'line-height', '13px'); e.style.height = '12px'; });
  }

  // ---------- Statistiken ----------

  // Samma val som i de andra listorna. Värdena står under varje namn, eftersom listan är full av
  // Tjings egna kolumner. Visar Tjing bara lagnamnet blir det lagets snitt.
  function ritaStats(eventId) {
    document.querySelectorAll('.xk-celler, .xk-namnlista, .xk-lagnamn, .xk-under, .xk-rubriker, .xk-nav, .xk-etikett').forEach(e => e.remove());
    aterstall();
    const huvuden = hittaRubrikrader();
    fastTabeller(huvuden);
    const kvar = new Set();
    const stada = () => document.querySelectorAll('.xk-grupp').forEach(el => { if (!kvar.has(el)) el.remove(); });
    const lag = !!document.querySelector(`a[href*="/event/${eventId}/teams"]`);
    const valda = valdaKolumner().filter(k => !k.text);
    if (!huvuden.length || !(valda.length || val.klubb || val.listNummer) || (!lag && !document.querySelector(`a[href*="/event/${eventId}/players"]`))) { stada(); return; }
    const post = farsk({ eventId, lag, status: 'ACCEPTED' });
    if (!post.rader) { stada(); return; }

    svavande = huvuden.flatMap(h => [...h.nextElementSibling.children]).flatMap(oppnaKort);
    const perNamn = efterNamn(post.rader), perRad = new Map();
    hittaNamn(perNamn).forEach((namn, el) => {
      const huvud = huvuden.find(h => h.nextElementSibling.contains(el));
      const rad = huvud && [...huvud.nextElementSibling.children].find(r => r.contains(el));
      if (rad && textRuta(el) && !svavar(el)) perRad.set(rad, [...(perRad.get(rad) || []), { el, namn }]);
    });
    const rader = [...perRad].flatMap(([rad, traffar]) => {
      const { data, linjer } = koppla(rad, traffar, perNamn);
      if (!data) return [];
      const snitt = data.lag && !linjer;
      const namn = linjer || [traffar[0].el];
      return [{ rad, snitt, cell: egna(rad).findIndex(c => c.contains(namn[0])),
                linjer: namn.map((el, i) => ({ namn: el, personer: snitt ? data.personer : [data.personer[i] || { okand: true }] })) }];
    });
    huvuden.forEach(huvud => {
      const har = rader.filter(r => r.rad.parentElement === huvud.nextElementSibling);
      const snitt = har.length > 0 && har.every(r => r.snitt);
      const kolumner = valda.filter(k => !!k.lagsnitt === snitt);
      const klubb = val.klubb && !snitt, bada = badaSyns(kolumner);
      if (!har.length || (snitt && !kolumner.length)) return;
      har.filter(r => r.snitt === snitt).forEach(r => r.linjer.forEach((l, i) => {
        const nytt = skapa('xk-grupp', 'xk-grupp xk-ist');
        const p = l.personer;
        kolumner.forEach(k => {
          const del = statsVarde(k, p), text = snitt ? snittRubrik(kolumnSnitt(k, p)) + '\n' + medNamn(p) : bada ? '' : tips(p);
          if (text) del.title = text;
          nytt.append(del);
        });
        const nummer = snitt ? '' : egetNummer(r.rad, p);
        if (nummer) nytt.append(skapa('span', 'xk-nr', nummer));
        // Klubben sist. Ryms den inte efter ratingen får den en egen rad.
        if (klubb && p[0].klubb) {
          nytt.append(skapa('span', 'xk-klubb', p[0].klubb));
          nytt.lastElementChild.title = p[0].klubb;
        }
        if (!nytt.children.length) return;
        l.el = laggIKort(r.rad, nytt, i, egna(r.rad).pop(), false);
        kopieraText(l.namn, l.el);
        kvar.add(l.el);
      }));
      statsUnder(har);
    });
    stada();
  }

  function statsVarde(k, personer) {
    const del = skapa('span', 'xk-del');
    if (k.lagsnitt) return snittDelar(kolumnSnitt(k, personer), del);
    const p = personer[0], tal = skapa('span', 'xk-tal');
    if (k.blandad && !p.okand) { del.append(...blandadRating(k, p)); return del; }
    if (k.rating && !p.okand) del.append(ikon(...R_IKON[k.rating]));
    tal.append(varde(k, p));
    del.append(tal);
    return del;
  }

  // Liten text under varje namn, och raden växer om det behövs
  function statsUnder(rader) {
    const alla = rader.flatMap(({ rad, linjer, cell }) => linjer.filter(l => l.el).map(l => ({ ...l, rad, cell })));
    // Ryms inte värdena före nästa kolumn delas de upp på två rader
    alla.forEach(l => {
      const b = textRuta(l.namn), nasta = egna(l.rad).slice(l.cell + 1).map(textRuta).filter(q => q && q.left > b.left).map(q => q.left);
      const plats = Math.min(l.rad.getBoundingClientRect().right, ...nasta) - 6 - b.left;
      Object.assign(l.el.style, { height: 'auto', width: Math.floor(plats) + 'px' });
      l.hojd = Math.max(1, Math.round(l.el.getBoundingClientRect().height / 15)) * 15;
    });
    alla.forEach(({ namn, hojd }) => satt(namn, 'padding-bottom', parseFloat(getComputedStyle(namn).paddingBottom) + hojd + 'px'));
    alla.forEach(({ rad, namn, el, hojd }) => {
      const ruta = rad.getBoundingClientRect(), b = textRuta(namn);
      el.style.left = Math.round(b.left - ruta.left) + 'px';
      el.style.height = hojd + 'px';
      el.style.top = Math.round(b.bottom - ruta.top - 1) + 'px';
    });
  }

  function ritaResultat(sida, rader, valda, visaNamn, utanNamn) {
    if (rader.length === 0) return;
    const grupper = [...new Set(rader.map(r => r.rad.parentElement))].map(lista => {
      const egnaRader = rader.filter(r => r.rad.parentElement === lista);
      const klara = new Set(egnaRader.map(r => r.rad));
      const antal = egna(egnaRader[0].rad).length;
      [...lista.children].filter(r => !klara.has(r) && egna(r).length === antal).forEach(rad => egnaRader.push({ rad, data: null }));
      return { lista, rader: egnaRader, huvud: lista.previousElementSibling };
    }).filter(g => g.huvud);
    if (grupper.length === 0) return;
    tabellYta = grupper[0].lista.parentElement;
    while (!grupper.every(g => tabellYta.contains(g.lista))) tabellYta = tabellYta.parentElement;

    aterstall();
    tabeller = { huvuden: grupper.map(g => g.huvud), rader };
    // "PDGA" är här numret. Ratingen är den rubrik som har en ikon framför sig.
    grupper.forEach(g => {
      g.rubriker = egnaRubriker(g.huvud).filter(textRuta);
      g.rating = g.rubriker.findIndex(r => r.querySelector('svg, img') && /(tjing|pdga)$/i.test(synligText(r)));
      g.t = { resultat: true, bred: true, huvud: g.huvud, namn: egna(g.rader[0].rad).findIndex(c => c.contains(g.rader[0].p)) };
    });
    const medRating = grupper.find(g => g.rating > 0);
    const visar = medRating ? (/pdga$/i.test(synligText(medRating.rubriker[medRating.rating])) ? 'pdga' : 'tjing') : null;
    const falt = visar === 'pdga' ? 'pdgaRating' : 'tjingRating';
    rader.filter(r => !r.linjer).forEach(r => r.data?.personer.sort((a, b) => (a[falt] || Infinity) - (b[falt] || Infinity) || 0));
    // Var Tjings egen rating slutar, om den ska döljas
    const doljs = skaDoljas(visar, utanNamn);
    grupper.forEach(g => { g.dold = doljs && g.rating > 0; });
    const doljHar = () => grupper.filter(g => g.dold).forEach(g => {
      const rubrik = g.rubriker[g.rating], x = textRuta(rubrik).right;
      g.rader.forEach(({ rad }) => egna(rad).forEach(cell => {
        const b = textRuta(cell);
        if (b && Math.abs(b.right - x) < 24 && /^[\d\s–-]+$/.test(synligText(cell))) dolj(cell);
      }));
      dolj(rubrik);
    });

    const kolumner = valda.filter(k => !k.rating || k.rating !== visar || (doljs && felOrdning(visar)))
      .map(k => ({ ...k, bredd: k.text ? 0 : rubrikBredd(k, grupper[0].huvud, true) - 8 }));
    // Klubben får så mycket plats som den längsta behöver, inom rimliga gränser
    const klubb = kolumner.find(k => k.text), namnen = rader.find(r => r.p);
    if (klubb) {
      const storlek = parseFloat(getComputedStyle(textElement(namnen.p)).fontSize);
      const langst = Math.max(0, ...rader.flatMap(r => r.data?.personer || []).filter(p => p.klubb).map(p => textbredd(p.klubb, namnen.p, storlek)));
      if (langst) klubb.bredd = Math.ceil(Math.min(260, Math.max(90, langst + 24)));
      else kolumner.splice(kolumner.indexOf(klubb), 1);
    }
    tjingVisar = doljs ? null : visar;
    if (tjingVisar && !kolumner.some(k => k.rating)) grupper.filter(g => g.rating > 0).forEach(g => {
      const x = textRuta(g.rubriker[g.rating]).right;
      tipsaKolumn(g.rader, r => egna(r.rad).filter(c => { const b = textRuta(c); return b && Math.abs(b.right - x) < 24 && /^\d{3,4}$/.test(synligText(c)); }));
    });
    sortering = null;   // i en resultatlista är det placeringen som gäller, så här går det inte att sortera
    const bort = (g, vilka) => g.lista.parentElement.querySelectorAll(vilka).forEach(e => e.remove());

    grupper.forEach(g => {
      if (visaNamn) ritaNamn(g.rader, g.t);
      else bort(g, '.xk-namnlista, .xk-lagnamn');
    });

    // Samma lägen i alla tabeller, så att kolumnerna står i linje nedåt sidan
    const summa = () => kolumner.reduce((a, k) => a + k.bredd, 0);
    const matt = grupper.map(luckan);
    const vanster = Math.max(...matt.map(l => l.vanster)), hoger = Math.min(...matt.map(l => l.hoger));
    // Blir det trångt kortas klubben, och räcker inte det står den under namnet.
    // I lag flyttas då alla värden ner, så att klubben får plats med dem.
    let klubbUnder = false;
    const plan = hoger - vanster - 3 * LUFT;
    if (kolumner.includes(klubb) && summa() > plan) {
      const kvar = plan - summa() + klubb.bredd;
      if (kvar >= 120) klubb.bredd = Math.floor(kvar);
      else if (kvar >= 0 && !rader.some(r => r.data?.lag)) { klubbUnder = true; kolumner.splice(kolumner.indexOf(klubb), 1); }
    }
    const bredd = summa();
    if (!klubbUnder) document.querySelectorAll('.xk-klubbrad').forEach(e => e.remove());
    if (kolumner.length && hoger - vanster >= bredd + 3 * LUFT) {
      const platsen = doljs ? Math.max(...grupper.filter(g => g.dold).map(g => textRuta(g.rubriker[g.rating]).right)) + 4 - kolumner[0].bredd : 0;
      const start = Math.round(doljs ? Math.min(Math.max(vanster + LUFT, platsen), hoger - LUFT - bredd) : medRating ? vanster + LUFT : Math.max(vanster + LUFT, hoger - 3 * LUFT - bredd));
      grupper.forEach(g => {
        bort(g, '.xk-under');
        g.rader.forEach(({ rad, p, data, linjer }) => sattCeller(rad, data, kolumner, false, start, p || g.rader[0].p, linjer));
        ritaRubriker(g.t, kolumner, start, 1, bredd);
      });
      if (klubbUnder) klubbrader(rader);
      doljHar();
      return;
    }

    const baraNummer = !utanNamn && rader.some(r => r.data && egetNummer(r.rad, r.data.personer));
    if (kolumner.length === 0 && !baraNummer) { grupper.forEach(g => bort(g, '.xk-under, .xk-celler, .xk-rubriker')); doljHar(); return; }
    aterstall();
    grupper.forEach(g => {
      bort(g, '.xk-namnlista, .xk-lagnamn, .xk-celler, .xk-rubriker');
    });
    // Ratingen bredvid namnen, men bara om den ryms på alla rader. Annars under dem.
    const flera = grupper.flatMap(g => g.rader).filter(r => r.linjer && !r.namnlista && r.data);
    const plats = flera.length ? talbredd(flera[0].linjer[0], flera.flatMap(r => r.data.personer)) : '';
    const bredvid = flera.length > 0 && flera.every(r => ritaBredvid(r, kolumner.filter(k => !k.lagsnitt && !k.text), plats));
    if (!bredvid) grupper.forEach(g => bort(g, '.xk-bredvid'));
    grupper.forEach(g => {
      g.rader.forEach(r => {
        if (r.namnlista) r.linjer = r.namnlista = null;   // namnen skrivs i stället på raden under
        ritaUnder(r, kolumner, visaNamn, bredvid && flera.includes(r));
      });
    });
    doljHar();
  }

  // Lediga utrymmet mellan namnet (eller Tjings rating) och nästa kolumn
  function luckan(g) {
    const kant = el => {
      const b = textRuta(el);
      return { left: Math.min(b.left, ...[...el.querySelectorAll('svg, img')].map(x => x.getBoundingClientRect()).filter(x => x.width > 0).map(x => x.left)), right: b.right };
    };
    // Den sista av Tjings kolumner som ska synas före våra
    const sista = g.dold ? g.rating - 1 : g.rating;
    const ankare = Math.max(0, sista), nasta = g.rubriker[(g.dold ? g.rating : ankare) + 1];
    const cellVid = (rad, x) => egna(rad).map(textRuta).filter(b => b && Math.abs(b.right - x) < 24);
    let vanster = kant(g.rubriker[ankare]).right, hoger = nasta ? kant(nasta).left : g.huvud.getBoundingClientRect().right;
    g.rader.forEach(r => {
      if (sista < 1) {
        const b = textRuta(egna(r.rad)[g.t.namn]);
        if (b) vanster = Math.max(vanster, b.right);
        const extra = r.rad.querySelector(':scope > .xk-namnlista, :scope > .xk-lagnamn');
        if (extra) vanster = Math.max(vanster, extra.getBoundingClientRect().right);
      } else cellVid(r.rad, kant(g.rubriker[ankare]).right).forEach(b => { vanster = Math.max(vanster, b.right); });
      if (nasta) cellVid(r.rad, kant(nasta).right).forEach(b => { hoger = Math.min(hoger, b.left); });
    });
    return { vanster, hoger };
  }

  const UNDERRAD = 19;

  // Rating till höger om varje spelares namn. Säger nej om det inte får plats.
  function ritaBredvid(r, kolumner, bredd) {
    if (kolumner.length === 0) return false;
    const bada = badaSyns(kolumner);
    if (getComputedStyle(r.rad).position === 'static') r.rad.style.position = 'relative';
    const nytt = skapa('xk-under', 'xk-under xk-bredvid');
    r.data.personer.forEach(p => {
      const linje = skapa('div', 'xk-linje');
      if (!p.okand) kolumner.forEach(k => {
        const del = skapa('span', 'xk-del'), tal = skapa('span', 'xk-tal');
        if (k.blandad) del.append(...blandadRating(k, p));
        else {
          if (k.rating) del.append(ikon(...R_IKON[k.rating]));
          else del.append(oversatt(k.rubrik) + ' ');
          tal.append(varde(k, p));
          del.append(tal);
        }
        if (!bada) del.title = badaTal(p);
        linje.append(del);
      });
      nytt.append(linje);
    });
    let el = r.rad.querySelector(':scope > .xk-bredvid');
    if (!el || el.innerHTML.replace(/ style="[^"]*"/g, '') !== nytt.innerHTML) {
      el?.remove();
      el = nytt;
      r.rad.insertBefore(el, egna(r.rad).pop());
    }
    kopieraText(r.linjer[0], el);
    el.style.setProperty('--xk-tal', bredd);
    const ruta = r.rad.getBoundingClientRect(), rader = r.linjer.map(textRuta);
    const celler = egna(r.rad), cell = celler.findIndex(c => c.contains(r.linjer[0]));
    const nasta = celler.slice(cell + 1).map(textRuta).filter(Boolean).map(q => q.left);
    const slut = Math.min(ruta.right, ...nasta) - 14;
    el.style.right = Math.round(ruta.right - slut) + 'px';
    el.style.top = '0px';
    [...el.children].forEach((linje, i) => {
      linje.style.top = Math.round((rader[i].top + rader[i].bottom) / 2 - ruta.top - 9.5) + 'px';
    });
    const ryms = [...el.children].every((linje, i) => rader[i].right + 8 <= linje.getBoundingClientRect().left);
    if (!ryms) el.remove();
    return ryms;
  }

  // Värden som inte ryms på bredden flyttas till en egen rad under
  const delade = new WeakMap();   // rutan -> innehållet innan det delades upp
  function delaLinjer(el, hoger) {
    for (let linje = el.firstElementChild; linje; linje = linje.nextElementSibling) {
      let ny = null;
      while (linje.children.length > 1 && !linje.querySelector('.xk-spelare') && linje.lastElementChild.getBoundingClientRect().right > hoger) {
        ny = ny || skapa('div', linje.className);
        ny.prepend(linje.lastElementChild);
      }
      if (ny) linje.after(ny);
    }
  }

  function ritaUnder(r, kolumner, visaNamn, bredvid) {
    let el = r.rad.querySelector(':scope > .xk-under:not(.xk-bredvid)');
    const personer = r.data?.personer || [];
    if (personer.length === 0) { el?.remove(); return; }

    const perSpelare = r.data?.utanNamn ? [] : kolumner.filter(k => !k.lagsnitt && !k.text), snittKol = kolumner.filter(k => k.lagsnitt);
    const klubbar = kolumner.some(k => k.text) ? [...new Set(personer.map(p => p.klubb).filter(Boolean))].join(' / ') : '';
    const nytt = skapa('xk-under', 'xk-under');
    const bada = badaSyns(perSpelare);
    const rad = (namn, varden, vilka = personer) => {
      const linje = skapa('div', 'xk-linje');
      if (namn) linje.append(skapa('span', 'xk-spelare', namn));
      varden.forEach(([k, v]) => {
        const del = skapa('span', 'xk-del');
        if (!bada && tips(vilka)) del.title = tips(vilka);
        if (k.blandad) {
          del.append(...[v].flat());
          linje.append(del);
          return;
        }
        if (rIkon(k)) del.append(ikon(...R_IKON[rIkon(k)]));
        // Står båda ratingarna före säger talets plats vad det är, och namnen får mer plats
        else if (k.grupp !== 'skillnad' || varden.filter(([x]) => x.rating).length < 2) del.append(rNamn(k) + ' ');
        const tal = skapa('span', 'xk-tal');
        tal.append(...[v].flat());
        del.append(tal);
        linje.append(del);
      });
      nytt.append(linje);
    };
    const ett = (k, p) => (k.blandad && !p.okand ? blandadRating(k, p) : [varde(k, p)]);
    if (visaNamn && val.namn === 'bada' && r.linjer && !r.lagSyns && r.data.namn) rad(r.data.namn, []);
    if (bredvid) { /* redan på spelarens rad */ }
    else if (r.data.lag && visaNamn && !r.linjer) personer.forEach(p => rad(p.namn || '–', perSpelare.map(k => [k, ett(k, p)]), [p]));
    else if (perSpelare.length) rad('', perSpelare.map(k => [k, personer.flatMap((p, i) => [...(i ? [' / '] : []), ...ett(k, p)])]));
    if (snittKol.length) {
      snittKol.forEach(k => {
        const linje = nytt.lastElementChild?.classList.contains('xk-snittlinje') ? nytt.lastElementChild : skapa('div', 'xk-linje xk-snittlinje');
        const del = skapa('span', 'xk-del', oversatt(k.rubrik) + ' ');
        del.title = snittRubrik(kolumnSnitt(k, personer)) + '\n' + medNamn(personer);
        linje.append(snittDelar(kolumnSnitt(k, personer), del));
        nytt.append(linje);
      });
    }

    // Numret och klubben sist på raden. Har de för lite plats där får de en egen rad.
    const nummer = r.data?.utanNamn ? '' : egetNummer(r.rad, personer);
    if (klubbar || nummer) {
      if (r.data.lag || !nytt.lastElementChild) rad('', []);
      if (nummer) nytt.lastElementChild.append(skapa('span', 'xk-nr', nummer));
      if (klubbar) nytt.lastElementChild.append(skapa('span', 'xk-klubb', klubbar));
    }

    // Bara spelarna: snittet tar lagnamnets plats. Spelarna får inte stå där, eftersom
    // deras rating då skulle hamna på Tjings resultat.
    const ensam = visaNamn && val.namn === 'spelare' && r.data.lag && !r.linjer;
    if (ensam) nytt.prepend(nytt.querySelector('.xk-snittlinje') || skapa('div', 'xk-linje'));

    if (nytt.children.length === 0) { el?.remove(); return; }
    const kalla = nytt.innerHTML;
    if (!el || delade.get(el) !== kalla || el.dataset.bredd !== String(r.rad.clientWidth)) {
      el?.remove();
      el = nytt;
      delade.set(el, kalla);
      el.dataset.bredd = r.rad.clientWidth;
      r.rad.insertBefore(el, egna(r.rad).pop());
    }
    if (getComputedStyle(r.rad).position === 'static') r.rad.style.position = 'relative';
    const ruta = r.rad.getBoundingClientRect(), stil = getComputedStyle(r.rad), namn = textRuta(r.linjer ? r.linjer[r.linjer.length - 1] : r.p);
    el.classList.toggle('xk-ensam', ensam);
    if (ensam) satt(egna(r.rad).find(c => c.contains(r.p)) || r.p, 'opacity', '0');
    kopieraText(r.p, el);
    el.style.left = Math.round(namn.left - ruta.left) + 'px';
    delaLinjer(el, ruta.right);
    // Ett långt namn kan sticka ner under raden, och då får raden växa lite till
    const over = ensam ? 0 : Math.max(0, Math.round(namn.bottom - ruta.bottom + 6));
    const extra = el.children.length * UNDERRAD + over - (ensam ? Math.round(namn.bottom - namn.top) : 0);
    satt(r.rad, 'box-sizing', 'border-box');
    satt(r.rad, 'padding-bottom', parseFloat(stil.paddingBottom) + extra + 'px');
    satt(r.rad, 'min-height', ruta.height + extra + 'px');
    el.style.color = ensam ? getComputedStyle(textElement(r.p)).color : '';
    el.style.top = Math.round(ensam ? namn.top - ruta.top : Math.min(ruta.height - 6 + over, namn.bottom - ruta.top + 5)) + 'px';
  }

  // ---------- Sortering ----------

  let aktuelltEvent = null;
  const lyssnar = new WeakSet();

  function snitt(data, k) {
    if (data?.utanNamn && !k.lagsnitt) return null;
    const tal = (data?.personer || []).map(k.tal).filter(v => v != null);
    return tal.length ? tal.reduce((a, b) => a + b, 0) / tal.length : null;
  }

  // Raderna flyttas inte i sidan, bara visuellt med CSS "order". Då störs inte
  // Tjings egen uppdatering av listan. De som saknar värde hamnar alltid sist.
  function sortera(rader, t, k) {
    const lista = rader[0].rad.parentElement;
    const plats = new Map([...lista.children].map((el, i) => [el, i]));
    const ordnade = rader.map(r => ({ rad: r.rad, varde: snitt(r.data, k) })).sort((a, b) => {
      if ((a.varde == null) !== (b.varde == null)) return a.varde == null ? 1 : -1;
      const skillnad = a.varde == null ? 0 : (b.varde - a.varde) * (sortering.fallande ? 1 : -1);
      return skillnad || plats.get(a.rad) - plats.get(b.rad);
    });
    if (!/flex|grid/.test(getComputedStyle(lista).display)) {
      satt(lista, 'display', 'flex');
      satt(lista, 'flex-direction', 'column');
    }
    ordnade.forEach(({ rad }, i) => {
      satt(rad, 'order', String(i + 1));
      const nr = egna(rad).find(arNummer) || rad.firstElementChild;
      satt(nr, '--xk-storlek', getComputedStyle(nr).fontSize);
      nr.dataset.xkNr = i + 1;
    });
    // Tjings egen sorterade rubrik ska se ut som de andra: grå och utan pil
    if (t.huvud) tjingSortering(t.huvud).forEach(r => {
      const text = textRuta(r);
      satt(textElement(r), 'color', GRA);
      r.querySelectorAll('svg, img').forEach(s => {
        const arPil = s.getBoundingClientRect().left >= text.right - 2;
        satt(s, 'opacity', arPil ? '0' : '0.6');
      });
    });
  }

  // Den av Tjings rubriker som har en sorteringspil (pilarna längst till höger räknas inte)
  function tjingSortering(huvud) {
    const kant = huvud.getBoundingClientRect().right;
    return egnaRubriker(huvud).filter(r => {
      const text = textRuta(r);   // R-ikonen före "Tjing" är ingen sorteringspil
      return text && [...r.querySelectorAll('svg, img')].some(s => {
        const b = s.getBoundingClientRect();
        return b.width > 0 && b.left >= text.right - 2 && b.left < kant - 90;
      });
    });
  }

  function vaxlaSortering(id) {
    vrid = sortering?.id === id;   // bara när riktningen byts, inte när pilen dyker upp
    sortering = { id, eventId: aktuelltEvent, fallande: sortering?.id === id ? !sortering.fallande : true };
    rita();
    vrid = false;
  }

  // Klick på Tjings rubriker tar tillbaka Tjings ordning. Var det rubriken Tjing
  // redan sorterar på räcker det så, utan att deras riktning också vänds.
  function lyssnaPaRubriker(huvud) {
    if (lyssnar.has(huvud)) return;
    lyssnar.add(huvud);
    huvud.addEventListener('click', e => {
      if (!sortering || e.target.closest('.xk-rubriker, .xk-nav, .xk-etikett')) return;
      const rubrik = egnaRubriker(huvud).find(r => r.contains(e.target));
      if (!rubrik || !textRuta(rubrik)) return;
      if (tjingSortering(huvud).includes(rubrik)) { e.stopPropagation(); e.preventDefault(); }
      sortering = null;
      planera();
    }, true);
  }

  // Samma rörelse som Tjings pil: ett halvt varv via vänster, medsols upp och motsols ner
  let vrid = false;
  let vridning = { duration: 300, easing: 'ease' };

  function vridPil(svg, upp) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const lagen = [{ transform: 'rotate(0deg)' }, { transform: 'rotate(180deg)' }];
    svg.animate(upp ? lagen : lagen.reverse(), vridning);
  }

  // Ta tid och mjukhet från Tjings egen pil om den har en övergång
  function lasVridning(huvud) {
    for (const rubrik of tjingSortering(huvud)) {
      const svg = [...rubrik.querySelectorAll('svg, img')].pop();
      for (const el of [svg, svg.parentElement, svg.firstElementChild]) {
        if (!el) continue;
        const s = getComputedStyle(el);
        const i = s.transitionProperty.split(', ').findIndex(p => /^(all|transform|rotate)$/.test(p));
        const tider = s.transitionDuration.split(', ');
        const tid = i < 0 ? 0 : parseFloat(tider[i % tider.length]) * 1000;
        if (tid > 0 && tid <= 1500) {
          const mjuk = s.transitionTimingFunction.match(/[a-z-]+(\([^)]*\))?/g) || ['ease'];
          vridning = { duration: tid, easing: mjuk[i % mjuk.length] };
          return;
        }
      }
    }
  }

  const pil = k => (sortering?.id === k.id ? (sortering.fallande ? '↓' : '↑') : '');

  // Rubrikens text + plats för sorteringspilen + luft till nästa kolumn. Platsen
  // finns alltid, så att kolumnerna inte hoppar när man sorterar.
  const duk = document.createElement('canvas').getContext('2d');
  function rubrikBredd(k, huvud, forsta) {
    const text = rNamn(k);
    const synliga = egnaRubriker(huvud).filter(textRuta);
    const s = getComputedStyle(textElement(forsta ? synliga[0] : synliga.pop()));
    duk.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    const sparr = (parseFloat(s.letterSpacing) || 0) * text.length;
    return Math.ceil(duk.measureText(text).width + sparr) + (rIkon(k) ? 19 : 0) + 8 + 12 + 16;
  }

  function ikon(vagar, klass, vy = '0 0 16 16') {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', vy);
    svg.setAttribute('class', klass);
    svg.setAttribute('aria-hidden', 'true');
    const v = document.createElementNS(NS, 'path');
    v.setAttribute('d', vagar);
    svg.append(v);
    return svg;
  }

  // Tjing har ett eget typsnitt per vikt. Stilen måste därför tas från elementet
  // som texten faktiskt ligger i, inte från rubrikens yttersta element.
  function textElement(el) {
    const noder = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (noder.nextNode()) if (noder.currentNode.data.trim()) return noder.currentNode.parentElement;
    return el;
  }

  function kopieraText(fran, till) {
    const stil = getComputedStyle(textElement(fran));
    ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'lineHeight', 'textTransform', 'webkitFontSmoothing']
      .forEach(s => { if (till.style[s] !== stil[s]) till.style[s] = stil[s]; });
  }

  // Samma höjd som förlagan, oavsett hur Tjings rubrikrad är uppbyggd
  function justeraHojd(el, mall) {
    el.style.transform = '';
    const egen = textRuta(el), mal = textRuta(mall);
    if (!egen || !mal) return;
    const y = ((mal.top + mal.bottom) - (egen.top + egen.bottom)) / 2;
    if (Math.abs(y) > 0.25) el.style.transform = `translateY(${y.toFixed(2)}px)`;
  }

  const GRA = '#7f8297', MORK = '#2f323c';   // Tjings rubrikfärger: vanlig och aktiv sortering

  // Rating märks som på Tjing: ett R i en fyrkant för Tjing och i en romb för PDGA
  const BOKSTAV = 'v-5.8h2.6c1.35 0 2.2.75 2.2 1.95 0 .85-.45 1.45-1.15 1.75l1.3 2.1h-1.6l-1.1-1.9h-.8v1.9zm1.45-4.55v1.45h1.05c.55 0 .85-.28.85-.73s-.3-.72-.85-.72z';
  const R_IKON = {
    tjing: ['M2.6 0h6.8A2.6 2.6 0 0 1 12 2.6v6.8A2.6 2.6 0 0 1 9.4 12H2.6A2.6 2.6 0 0 1 0 9.4V2.6A2.6 2.6 0 0 1 2.6 0zM3.7 8.9' + BOKSTAV, 'xk-r', '0 0 12 12'],
    pdga: ['M6.1.6a2 2 0 0 1 2.8 0l5.5 5.5a2 2 0 0 1 0 2.8l-5.5 5.5a2 2 0 0 1-2.8 0L.6 8.9a2 2 0 0 1 0-2.8zM5.2 10.4' + BOKSTAV, 'xk-r xk-romb', '0 0 15 15']
  };
  // Romben och fyrkanten ovanpå varandra: ett snitt av båda sorterna
  R_IKON.blandat = ['M7.50 0.00L9.70 2.20L12.80 2.20L12.80 5.30L15.00 7.50L12.80 9.70L12.80 12.80L9.70 12.80L7.50 15.00L5.30 12.80L2.20 12.80L2.20 9.70L0.00 7.50L2.20 5.30L2.20 2.20L5.30 2.20zM5.2 10.4' + BOKSTAV, 'xk-r xk-romb xk-blandat', '0 0 15 15'];
  const rIkon = k => k.rating || k.ikon;
  const rNamn = k => (k.rating === 'pdga' ? 'PDGA' : k.rating === 'tjing' ? 'Tjing' : oversatt(k.rubrik));

  function rubrikKnapp(k, klass, text, sorterbar = true) {
    // div i stället för button, så att Tjings knappstil inte slår igenom
    const b = skapa('div', klass + (sorterbar ? ' xk-sort' : ''), rIkon(k) ? null : text);
    if (rIkon(k)) {
      const etikett = skapa('span', 'xk-rtext');
      etikett.append(ikon(...R_IKON[rIkon(k)]), rNamn(k));
      b.append(etikett);
    }
    b.style.color = pil(k) ? MORK : GRA;
    if (pil(k)) {
      b.dataset.pil = pil(k);
      const svg = ikon('M6 .3V11M1.05 6.05 6 11l4.95-4.95', 'xk-sortpil', '0 0 12 13');
      const upp = pil(k) === '↑';
      if (upp) svg.style.transform = 'rotate(180deg)';
      b.append(svg);
      if (vrid) vridPil(svg, upp);
    }
    if (!sorterbar) return b;
    b.tabIndex = 0;
    b.setAttribute('role', 'button');
    b.setAttribute('aria-label', `${oversatt('Sortera på')} ${oversatt(k.namnSmal || k.namn)}`);
    b.addEventListener('click', e => { e.stopPropagation(); vaxlaSortering(k.id); });
    b.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); vaxlaSortering(k.id); }
    });
    return b;
  }

  // ---------- Smal tabell: en kolumn i taget, med pilar ----------

  // Tjing visar en kolumn åt gången och Tjing-ratingen är sist. Våra kolumner
  // blir extra sidor efter den. Pilarna ersätts bara på de sidorna, i övrigt
  // sköter Tjings egna pilar bläddringen.
  function bladdra(rader, t, kolumner) {
    if (!t.harRating || !t.huvud) {
      const namn = rader.some(r => r.namnlista);
      egenSida = -1;
      rensa();
      if (namn) ritaNamn(rader, t);
      return;
    }
    // Är Tjings rating dold börjar våra kolumner på dess plats
    const lagsta = t.dold && kolumner.length ? 0 : -1;
    egenSida = Math.max(lagsta, Math.min(egenSida, kolumner.length - 1));
    ritaPilar(t.huvud, kolumner, lagsta);

    if (egenSida < 0) {
      document.querySelectorAll('.xk-celler').forEach(e => e.remove());
      if (t.dold) {
        rader.forEach(r => dolj(egna(r.rad)[t.nasta]));
        dolj(t.rubrik);
      }
      return;
    }
    const k = kolumner[egenSida];
    const rutor = i => rader.map(r => textRuta(egna(r.rad)[i])).filter(Boolean);
    const start = Math.round(Math.max(...rutor(t.nasta).map(b => b.right)) + 4 - k.bredd);
    const flytt = Math.ceil(Math.max(0, Math.max(...rutor(t.ankare).map(b => b.right)) + 10 - start));

    const klassBredd = Math.max(...rutor(t.ankare).map(b => b.right - b.left)) + 10;
    rader.forEach(({ rad, data, linjer }) => {
      const celler = egna(rad);
      dolj(celler[t.nasta]);
      if (flytt) skjut(celler[t.namn], celler.slice(t.namn + 1, t.ankare + 1), flytt);
      begransaNamn(rad, start - 10 - klassBredd);
      sattCeller(rad, data, [k], false, start, t.klass, linjer);
    });
  }

  function dolj(el) {
    if (!el) return;
    // opacity i stället för visibility: ärvs inte, så barnens egna övergångar stör inte mätningen
    satt(el, 'opacity', '0');
    satt(el, 'pointer-events', 'none');
  }

  function ritaPilar(huvud, kolumner, lagsta) {
    const kant = huvud.getBoundingClientRect().right;
    // Tjings egna pilar ligger längst till höger (saknas i laglistor)
    const pilar = egnaRubriker(huvud).flatMap(r => [...r.querySelectorAll('svg, img')])
      .filter(s => { const b = s.getBoundingClientRect(); return b.width > 0 && b.left > kant - 90; });
    const tjingBakat = pilar.length >= 2 ? pilar[pilar.length - 2] : null;

    const signatur = [egenSida, lagsta, kolumner.map(k => k.id + pil(k)), !!tjingBakat].join();
    let nav = huvud.querySelector(':scope > .xk-nav');
    if (!nav || nav.dataset.signatur !== signatur) {
      huvud.querySelectorAll(':scope > .xk-nav, :scope > .xk-etikett').forEach(e => e.remove());
      if (egenSida >= 0) {
        const k = kolumner[egenSida];
        huvud.append(rubrikKnapp(k, 'xk-etikett', oversatt(k.namnSmal || k.namn)));
      }
      nav = skapa('div', 'xk-nav');
      nav.dataset.signatur = signatur;
      const knapp = (tecken, namn, aktiv, gor) => {
        const b = skapa('button', 'xk-pil');
        b.append(ikon(tecken, 'xk-chevron'));
        b.type = 'button';
        b.setAttribute('aria-label', namn);
        b.disabled = !aktiv;
        b.addEventListener('click', e => { e.stopPropagation(); gor(); });
        nav.append(b);
      };
      const ga = steg => { egenSida += steg; rita(); };
      knapp('M10 3 5 8l5 5', oversatt('Föregående kolumn'), egenSida > lagsta || tjingBakat, () => {
        if (egenSida > lagsta) ga(-1);
        else {
          nav.remove();   // Tjings egna pilar tar över direkt
          tjingBakat.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
          planera();
        }
      });
      knapp('M6 3l5 5-5 5', oversatt('Nästa kolumn'), egenSida < kolumner.length - 1, () => ga(1));
      huvud.append(nav);
    }
    const stil = getComputedStyle(huvud);
    if (stil.position === 'static') huvud.style.position = 'relative';
    nav.style.backgroundColor = stil.backgroundColor;
    nav.style.borderRadius = `0 ${stil.borderTopRightRadius} ${stil.borderBottomRightRadius} 0`;
    const etikett = huvud.querySelector(':scope > .xk-etikett');
    if (etikett) {
      const mall = egnaRubriker(huvud).find(textRuta);
      if (!mall) return;
      kopieraText(mall, etikett);
      const kanter = [textRuta(mall).left, ...[...mall.querySelectorAll('svg, img')].map(s => s.getBoundingClientRect()).filter(b => b.width > 0).map(b => b.left)];
      etikett.style.left = Math.round(Math.min(...kanter) - huvud.getBoundingClientRect().left) + 'px';
      justeraHojd(etikett, mall);
      egnaRubriker(huvud).forEach(dolj);
    }
  }

  // ---------- Bred tabell: alla kolumner bredvid varandra ----------

  const LUFT = 16;             // mellan kolumner
  const MINST_NAMN = 270;      // längre namn än så får kortas
  const MINST_KLUBB = 120;     // den bredaste av Tjings kolumner kortas som mest hit
  const PILAR = 56;            // plats för pilarna när alla våra kolumner inte ryms

  function placera(rader, t, kolumner) {
    const rutor = i => rader.map(r => textRuta(egna(r.rad)[i])).filter(Boolean);
    const forsta = rader[0].rad.getBoundingClientRect();
    const rubriker = egnaRubriker(t.huvud).filter(r => textRuta(r) && !(t.dold && r === t.rubrik));

    // Tjings kolumner från namnet till och med den som våra ska stå efter. Är Tjings
    // rating dold tar våra kolumner dess plats.
    const ratingX = t.dold ? Math.min(textRuta(t.rubrik).left, ...rutor(t.rating).map(b => b.left),
      ...[...t.rubrik.querySelectorAll('svg, img')].map(x => x.getBoundingClientRect()).filter(x => x.width > 0).map(x => x.left)) : 0;
    const kol = [];
    for (let i = t.namn; i <= (t.dold ? t.fore : t.ankare); i++) {
      const r = rutor(i);
      if (r.length) kol.push({ i, vanster: Math.min(...r.map(b => b.left)), hoger: Math.max(...r.map(b => b.right)), rubriker: [] });
    }
    rader.forEach(r => {   // spelarnas namn under lagnamnet behöver också plats
      if (r.namnlista) kol[0].hoger = Math.max(kol[0].hoger, r.namnlista.getBoundingClientRect().right);
    });
    let hoger = t.nasta < 0 ? forsta.right : Math.min(...rutor(t.nasta).map(b => b.left));

    // Vilken rubrik hör till vilken kolumn? Rubriken kan vara bredare än värdena.
    rubriker.forEach(r => {
      const b = textRuta(r);
      if (b.left >= hoger - 2) return;
      const narmast = kol.reduce((a, k) => (Math.abs(k.vanster - b.left) < Math.abs(a.vanster - b.left) ? k : a));
      if (b.right >= hoger - 2 && Math.abs(narmast.vanster - b.left) > 60) { hoger = Math.min(hoger, b.left); return; }
      narmast.rubriker.push(r);
    });
    const namnX = kol[0].vanster;
    kol.forEach(k => k.rubriker.forEach(r => {
      const b = textRuta(r);
      const bilder = [...r.querySelectorAll('svg, img')].map(x => x.getBoundingClientRect()).filter(x => x.width > 0 && x.right < hoger);
      k.vanster = Math.min(k.vanster, b.left, ...bilder.map(x => x.left));
      k.hoger = Math.max(k.hoger, b.right, ...bilder.map(x => x.right));   // även sorteringspilen
    }));
    kol.forEach(k => { k.bredd = k.hoger - k.vanster; });
    const mitten = kol.slice(1);
    const storst = mitten.reduce((a, k) => (!a || k.bredd > a.bredd ? k : a), null);

    // Så mycket plats kan våra kolumner få utan att namnet klipps
    const namnBredd = Math.min(kol[0].hoger - namnX, MINST_NAMN) + 4;   // lite marginal mot avrundning
    const krymp = storst ? Math.max(0, storst.bredd - MINST_KLUBB) : 0;
    const plats = hoger - namnX - namnBredd - mitten.reduce((summa, k) => summa + k.bredd + LUFT, 0) + krymp - 2 * LUFT;
    const summa = lista => lista.reduce((a, k) => a + k.bredd, 0);

    // Ryms inte alla blir det sidor att bläddra mellan
    let sidor = [kolumner];
    if (summa(kolumner) > plats) {
      sidor = [[]];
      kolumner.forEach(k => {
        const sist = sidor[sidor.length - 1];
        if (sist.length && summa(sist) + k.bredd > plats - PILAR) sidor.push([k]);
        else sist.push(k);
      });
    }
    bredSida = Math.min(bredSida, sidor.length - 1);
    const visas = sidor[bredSida];
    const vara = Math.max(...sidor.map(summa)) + (sidor.length > 1 ? PILAR : 0);

    // Packa från höger, men flytta ingen kolumn mer än den behöver
    let kant = hoger - LUFT - vara;
    const start = Math.round(Math.min(kant, Math.max(kol[kol.length - 1].hoger + LUFT, ratingX)));
    kant = start;
    if (storst) {
      const behov = mitten.reduce((summa2, k) => summa2 + k.bredd + LUFT, 0) + namnBredd + LUFT - (start - namnX);
      storst.ny = behov > 0 ? Math.max(MINST_KLUBB, Math.floor(storst.bredd - behov)) : storst.bredd;
    }
    for (let n = mitten.length - 1; n >= 0; n--) {
      const k = mitten[n];
      const bredd = k.ny ?? k.bredd;
      k.flytt = Math.max(0, Math.ceil(k.vanster + bredd + LUFT - kant));
      kant = k.vanster - k.flytt;
    }
    const namnKant = kant - LUFT / 2;

    rader.forEach(({ rad, data, linjer }) => {
      const celler = egna(rad);
      if (egna(rad)[t.namn]?.getBoundingClientRect().right > namnKant) {
        const cell = celler[t.namn];
        const px = Math.ceil(cell.getBoundingClientRect().right - namnKant);
        korta(cell, namnKant);
        if (px > 0) skjut(cell, [], px);
      }
      begransaNamn(rad, namnKant);
      mitten.forEach(k => {
        const cell = celler[k.i];
        if (!cell) return;
        if (k.ny < k.bredd) korta(cell, k.vanster + k.ny);
        if (k.flytt) skjut(null, [cell], k.flytt);
      });
      sattCeller(rad, data, visas, true, start, t.klass, linjer);
    });
    mitten.forEach(k => { if (k.flytt) skjut(null, k.rubriker, k.flytt); });
    if (t.dold) doljRating(rader, t);
    ritaRubriker(t, visas, start, sidor.length, vara);
  }

  // Kortar texter som sticker ut till höger om gränsen, med hela texten i en bubbla
  function korta(cell, grans) {
    const noder = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    const element = new Set();
    while (noder.nextNode()) if (noder.currentNode.data.trim() && !svavar(noder.currentNode)) element.add(noder.currentNode.parentElement);
    element.forEach(el => {
      const ruta = textRuta(el);
      if (!ruta || ruta.right <= grans + 0.5) return;
      satt(el, 'display', 'block');
      satt(el, 'max-width', Math.floor(grans - ruta.left) + 'px');
      satt(el, 'overflow', 'hidden');
      satt(el, 'text-overflow', 'ellipsis');
      satt(el, 'white-space', 'nowrap');
      if (!el.title) { el.title = synligText(el); el.dataset.xkTitel = ''; }
    });
  }

  function sattCeller(rad, data, kolumner, bred, start, klassIndex, linjer) {
    if (getComputedStyle(rad).position === 'static') rad.style.position = 'relative';
    const nya = byggCeller(data, kolumner);
    // Samma typsnitt som klassen i raden, eller som namnet på resultatsidan
    kopieraText(klassIndex instanceof Element ? klassIndex : egna(rad)[klassIndex] || rad, nya);
    nya.classList.toggle('xk-bred', bred);
    let holder = rad.querySelector(':scope > .xk-celler');
    if (!holder || holder.innerHTML !== nya.innerHTML || holder.className !== nya.className) {
      holder?.remove();
      holder = nya;
      rad.insertBefore(holder, egna(rad).pop());
    }
    holder.style.top = rad.querySelector(':scope > .xk-lagnamn') ? LAGRAD + 'px' : '';
    holder.style.left = start - Math.round(rad.getBoundingClientRect().left) + 'px';
    if (linjer) { passaLinjer(holder, linjer); return; }
    holder.style.removeProperty('--xk-y');
    // Lag med tre eller fler: tätare rader, och högre rad bara om det ändå inte räcker
    const antal = Math.max(...[...holder.children].map(c => c.children.length));
    const hojd = rad.clientHeight;
    const radhojd = antal < 3 ? 30 : Math.max(20, Math.min(30, Math.floor((hojd - 12) / antal)));
    holder.style.setProperty('--xk-radhojd', radhojd + 'px');
    if (antal * radhojd > hojd) satt(rad, 'min-height', antal * radhojd + 8 + 'px');
  }

  // Visar Tjing bara lagnamnet skrivs spelarna under det, en rad var. Ligger utanför
  // radens egen layout, och värdena hamnar mitt för rätt namn precis som när Tjing
  // själv listar spelarna.
  const NAMNRAD = 20;

  const LAGRAD = 22;

  // Listar Tjing bara spelarna skrivs lagnamnet ovanför dem. Hela raden får luft
  // upptill, så att Tjings egna kolumner följer med sina spelare.
  function ritaLagnamn(r, t) {
    let el = r.rad.querySelector(':scope > .xk-lagnamn');
    const namn = r.data?.namn;
    const upprepar = namn && r.data.alla.every(p => namn.includes(p.namn));   // t.ex. "Bo Ek & Eva Al"
    if (!namn || r.lagSyns || upprepar) { el?.remove(); return; }
    if (!el) {
      el = skapa('xk-lagnamn', 'xk-lagnamn');
      r.rad.insertBefore(el, egna(r.rad).pop());
    }
    if (el.textContent !== namn) el.textContent = namn;
    if (getComputedStyle(r.rad).position === 'static') r.rad.style.position = 'relative';
    const stil = getComputedStyle(r.rad);
    const hojd = r.rad.getBoundingClientRect().height;
    satt(r.rad, 'box-sizing', 'border-box');
    satt(r.rad, 'padding-top', parseFloat(stil.paddingTop) + LAGRAD + 'px');
    satt(r.rad, 'min-height', hojd + LAGRAD + 'px');
    kopieraText(r.linjer[0], el);

    // Första spelarens hela rad, med bild och allt
    let forsta = r.linjer[0];
    while (forsta.parentElement !== r.rad && !(r.linjer[1] && forsta.parentElement.contains(r.linjer[1]))
      && !egna(r.rad).includes(forsta.parentElement)) forsta = forsta.parentElement;
    const f = forsta.getBoundingClientRect(), ruta = r.rad.getBoundingClientRect();
    el.style.maxWidth = '';
    el.style.left = Math.round(f.left - ruta.left) + 'px';
    el.style.top = Math.round(Math.max(3, f.top - ruta.top - 21)) + 'px';
    begransaNamn(r.rad, t.bred ? Infinity : textRuta(egna(r.rad)[t.ankare])?.left - 10);
  }

  function ritaNamn(rader, t) {
    rader.forEach(r => {
      if (r.linjer && !r.namnlista) {
        if (val.namn === 'bada') ritaLagnamn(r, t);
        else r.rad.querySelector(':scope > .xk-lagnamn')?.remove();
        return;
      }
      let lista = r.rad.querySelector(':scope > .xk-namnlista');
      const cell = egna(r.rad)[t.namn];
      const namn = (r.data?.personer || []).map(p => p.namn);
      if (namn.length === 0 || !textRuta(cell)) { lista?.remove(); return; }
      if (!lista || lista.dataset.namn !== namn.join('|')) {
        lista?.remove();
        lista = skapa('xk-namnlista', 'xk-namnlista');
        lista.dataset.namn = namn.join('|');
        namn.forEach(n => lista.append(skapa('span', 'xk-spelare', n)));
        r.rad.insertBefore(lista, egna(r.rad).pop());
      }
      if (getComputedStyle(r.rad).position === 'static') r.rad.style.position = 'relative';
      kopieraText(cell, lista);
      lista.style.maxWidth = '';
      // Bara spelarna: de tar lagnamnets plats och utseende
      const ensam = val.namn === 'spelare';
      lista.classList.toggle('xk-ensam', ensam);
      lista.style.color = ensam ? getComputedStyle(textElement(cell)).color : '';
      if (ensam) satt(cell, 'opacity', '0');

      const lagrad = textRuta(cell);
      const hojd = ensam ? 0 : Math.max(22, lagrad.bottom - lagrad.top);
      const allt = hojd + namn.length * (ensam ? 22 : NAMNRAD);
      if (r.rad.clientHeight < allt + 16) satt(r.rad, 'min-height', allt + 16 + 'px');
      const ruta = r.rad.getBoundingClientRect(), nu = textRuta(cell);
      const topp = ruta.top + (ruta.height - allt) / 2;
      if (!ensam) satt(cell, 'transform', `translateY(${(topp + hojd / 2 - (nu.top + nu.bottom) / 2).toFixed(1)}px)`);
      lista.style.left = Math.round(nu.left - ruta.left) + 'px';
      lista.style.top = Math.round(topp + hojd - ruta.top) + 'px';
      r.namnlista = lista;
      r.linjer = [...lista.children];
      begransaNamn(r.rad, t.bred ? Infinity : textRuta(egna(r.rad)[t.ankare])?.left - 10);
    });
  }

  function begransaNamn(rad, grans) {
    const lista = rad.querySelector(':scope > .xk-namnlista, :scope > .xk-lagnamn');
    if (lista && Number.isFinite(grans)) lista.style.maxWidth = Math.max(40, Math.floor(grans - lista.getBoundingClientRect().left)) + 'px';
  }

  // Varje värde mitt för sin spelare
  function passaLinjer(holder, linjer) {
    const mitt = el => { const r = textRuta(el); return r ? (r.top + r.bottom) / 2 : null; };
    const mal = linjer.map(mitt);
    const steg = mal.length > 1 ? (mal[mal.length - 1] - mal[0]) / (mal.length - 1) : 30;
    holder.style.setProperty('--xk-radhojd', steg.toFixed(2) + 'px');
    holder.style.setProperty('--xk-y', '0px');
    const varden = [...holder.querySelectorAll('.xk-cell:not(.xk-snitt)')].pop()?.children;
    const nu = varden && mitt(varden[0]);
    if (nu != null) holder.style.setProperty('--xk-y', (mal[0] - nu).toFixed(2) + 'px');
  }

  function skjut(namn, celler, px) {
    if (namn) {
      satt(namn, 'box-sizing', 'border-box');
      satt(namn, 'padding-right', px + 'px');
    }
    celler.forEach(c => satt(c, 'transform', `translateX(-${px}px)`));
  }

  function ritaRubriker(t, kolumner, start, antalSidor, bredd) {
    let el = t.huvud.querySelector(':scope > .xk-rubriker');
    const signatur = [bredSida, antalSidor, ...kolumner.map(k => k.id + pil(k))].join();
    if (!el || el.dataset.signatur !== signatur) {
      el?.remove();
      el = skapa('xk-rubriker', 'xk-rubriker ' + (t.resultat ? 'xk-hoger' : 'xk-bred'));
      el.dataset.signatur = signatur;
      kolumner.forEach(k => {
        const r = rubrikKnapp(k, 'xk-rubrik', oversatt(k.rubrik), !t.resultat);
        r.style.width = k.bredd + 'px';
        if (k.text) r.classList.add('xk-text');
        r.title = oversatt(k.namn);
        el.append(r);
      });
      if (antalSidor > 1) {
        const nav = skapa('div', 'xk-blad');
        const knapp = (tecken, namn, steg, aktiv) => {
          const b = skapa('button', 'xk-pil');
          b.type = 'button';
          b.append(ikon(tecken, 'xk-chevron'));
          b.title = namn;
          b.setAttribute('aria-label', namn);
          b.disabled = !aktiv;
          b.addEventListener('click', e => { e.stopPropagation(); bredSida += steg; rita(); });
          nav.append(b);
        };
        knapp('M10 3 5 8l5 5', oversatt('Föregående kolumner'), -1, bredSida > 0);
        knapp('M6 3l5 5-5 5', oversatt('Fler kolumner'), 1, bredSida < antalSidor - 1);
        el.append(nav);
      }
      t.huvud.append(el);
    }
    if (getComputedStyle(t.huvud).position === 'static') t.huvud.style.position = 'relative';
    const synliga = egnaRubriker(t.huvud).filter(textRuta);
    const mall = t.resultat ? synliga[0] : synliga.pop();
    kopieraText(mall, el);
    el.style.left = start - Math.round(t.huvud.getBoundingClientRect().left) + 'px';
    el.style.width = Math.round(bredd) + 'px';
    justeraHojd(el, mall);
  }

  // ---------- Start ----------

  // Vänta tills sidan lugnat sig, men aldrig längre än en halv sekund
  let vantarSedan = 0;
  function planera() {
    clearTimeout(timer);
    vantarSedan = vantarSedan || Date.now();
    timer = setTimeout(() => { vantarSedan = 0; rita(); }, Date.now() - vantarSedan > 420 ? 0 : 80);
  }

  chrome.storage.sync.get(STANDARDVAL, sparat => { val = tolkaVal(sparat); valjSprak(val.sprak); planera(); });
  chrome.storage.onChanged.addListener(andringar => {
    for (const [id, a] of Object.entries(andringar)) if (id in STANDARDVAL) val[id] = a.newValue ?? STANDARDVAL[id];
    tolkaVal(val);
    if (andringar.sprak) { valjSprak(val.sprak); rensa(); }
    planera();
  });
  // Tjing har alla kolumner kvar i sidan och byter genom att dölja och visa dem.
  // Därför räcker det inte att lyssna på nya element, även class och style behövs.
  observator.observe(document.body, {
    childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ['class', 'style', 'hidden']
  });
  // När telefonen vrids kan Safari låta Tjing byta innehåll inne i vår ritning. Därför ritas det om en gång till.
  let efterVridning = null;
  addEventListener('resize', () => {
    planera();
    foljMenyn();
    clearTimeout(efterVridning);
    efterVridning = setTimeout(planera, 400);
  });
  setInterval(() => { if (!document.hidden) kollaRond(); }, 700);
  addEventListener('scroll', () => { visaFlikar(); foljMenyn(); }, { passive: true });
  // Animerar Tjing listan mäter vi om när det är klart
  document.addEventListener('transitionend', e => { if (tabellYta?.contains(e.target)) planera(); }, true);
  document.fonts?.ready.then(planera);

  // Skyddsnät: har inget ritats på en sida där vi borde synas, titta efter igen några gånger
  let vaktad = '', forsok = 0;
  setInterval(() => {
    if (document.hidden) return;
    if (location.pathname !== vaktad) { vaktad = location.pathname; forsok = 0; }
    if (forsok >= 20 || ![SIDA, RESULTAT, ROND, GRUPPER].some(s => s.test(vaktad))) return;
    if (document.querySelector('.xk-celler, .xk-under, .xk-nav, .xk-namnlista, .xk-lagnamn, .xk-grupp, xk-rond, xk-info')) return;
    forsok++;
    planera();
  }, 1500);
})();


// Inställningarna i sidan: en knapp och en ruta nerifrån. Används bara av userscriptet.
// Tillägget har webbläsarens egen ruta, även på mobilen.

// En knapp nere till höger på tävlingssidorna. Allt ligger i en egen skuggrot, så att
// Tjings stilar inte påverkar rutan och rutan inte påverkar Tjing.
const vard = document.createElement('xk-installningar');
const rot = vard.attachShadow({ mode: 'open' });
const mall = new DOMParser().parseFromString(`<style>${"\n  :host { color-scheme: light dark; }\n  .ruta { font: 14px/1.35 system-ui, sans-serif; margin: 0; padding: 12px 14px; min-width: 352px; max-width: 420px; }\n  header { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 4px; }\n  h1 { font-size: 16px; margin: 0; }\n  h2 { font-size: 13px; margin: 5px 0 0; padding-top: 5px; border-top: 1px solid color-mix(in srgb, currentColor 15%, transparent); }\n  .rad { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 0 12px; min-height: 26px; }\n  .rad > :first-child { margin-right: auto; }\n  .rad:first-child { margin-top: 9px; padding-top: 5px; border-top: 1px solid color-mix(in srgb, currentColor 15%, transparent); }\n  label { display: flex; align-items: center; gap: 6px; padding: 3px 0; cursor: pointer; }\n  .sprak { font-size: 13px; padding: 0; }\n  input { width: 17px; height: 17px; margin: 0; flex: none; accent-color: #0f766e; }\n  select { font: inherit; font-size: 13px; padding: 2px 4px; }\n  .grund { font-size: 13px; opacity: .75; }\n  .fot { margin: 3px 0 0; font-size: 12px; opacity: .75; }\n  .stod { display: flex; align-items: center; gap: 8px; margin: 7px 0; padding: 7px 0; font-size: 13px; border: solid color-mix(in srgb, currentColor 15%, transparent); border-width: 1px 0; }\n  .stod svg { width: 18px; height: 18px; flex: none; }\n  a { color: #0f766e; }\n  @media (prefers-color-scheme: dark) { a { color: #5eead4; } }\n"}
  :host { all: initial; color-scheme: light dark; }
  [hidden] { display: none !important; }
  .knapp { position: fixed; z-index: 40; right: calc(12px + env(safe-area-inset-right)); bottom: calc(12px + env(safe-area-inset-bottom)); width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; background: #00628f; color: #fff; font: 800 21px/44px system-ui, sans-serif; text-align: center; box-shadow: 0 2px 10px rgb(0 0 0 / 30%); opacity: .85; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .bak { position: fixed; inset: 0; z-index: 2147483000; background: rgb(0 0 0 / 45%); display: flex; align-items: flex-end; justify-content: center; }
  .ruta { box-sizing: border-box; position: relative; width: 100%; max-width: 440px; min-width: 0; max-height: 92vh; max-height: 92dvh; overflow-y: auto; overscroll-behavior: contain; margin: 0; padding: 16px 16px calc(16px + env(safe-area-inset-bottom)); border-radius: 16px 16px 0 0; background: Canvas; color: CanvasText; font: 15px/1.35 system-ui, sans-serif; -webkit-text-size-adjust: 100%; }
  .rad { min-height: 40px; }
  label { min-height: 40px; box-sizing: border-box; }
  /* Under 16 px zoomar Safari in när en meny öppnas */
  select { font-size: 16px; min-height: 34px; max-width: 200px; }
  input { width: 20px; height: 20px; }
  .klar { display: block; width: 100%; min-height: 46px; margin-top: 14px; border: 0; border-radius: 10px; background: #00628f; color: #fff; font: 600 16px system-ui, sans-serif; cursor: pointer; }
</style>
<button class="knapp" type="button" hidden>R</button>
<div class="bak" hidden><div class="ruta" role="dialog" aria-modal="true">${"<header>\n  <h1 data-text>Inställningar<\/h1>\n  <label class=\"sprak\"><span data-text>Språk<\/span> <select id=\"sprak\" data-etikett=\"Språk\">\n    <option value=\"auto\" data-text>Automatiskt<\/option>\n    <option value=\"sv\" lang=\"sv\">Svenska<\/option>\n    <option value=\"en\" lang=\"en\">English<\/option>\n  <\/select><\/label>\n<\/header>\n<form id=\"val\"><\/form>\n<p class=\"fot\" data-text>* efter ett snitt: någon i laget saknar rating.<\/p>\n<p class=\"fot\" data-text>R i en stjärna: snitt av både PDGA och Tjing.<\/p>\n<p class=\"stod\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linejoin=\"round\"/><path d=\"M16 11h1.5a2.5 2.5 0 0 1 0 5H16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"/><path d=\"M8 3.5c-.8 1 .8 1.8 0 3M12 3.5c-.8 1 .8 1.8 0 3\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\"/><\/svg><span><span data-text>Gillar du tillägget?<\/span> <a href=\"https://ko-fi.com/peiza\" target=\"_blank\" rel=\"noopener noreferrer\" data-text>Bjud mig på en kaffe<\/a><\/span><\/p>\n<p class=\"fot\" data-text>Inofficiellt tillägg, utan koppling till Tjing.<\/p>"}<button class="klar" type="button"></button></div></div>`, 'text/html');
rot.append(...mall.head.childNodes, ...mall.body.childNodes);
document.documentElement.append(vard);

const knapp = rot.querySelector('.knapp'), bak = rot.querySelector('.bak'), ruta = rot.querySelector('.ruta'), klar = rot.querySelector('.klar');
const oppna = visa => {
  bak.hidden = !visa;
  if (visa) ruta.scrollTop = 0;
};
const sprakText = () => {
  const namn = oversatt('Inställningar');
  knapp.title = namn;
  knapp.setAttribute('aria-label', `Rating+ for Tjing – ${namn}`);
  ruta.setAttribute('aria-label', namn);
  klar.textContent = engelska ? 'Done' : 'Klar';
};
knapp.addEventListener('click', () => { sprakText(); oppna(true); });
klar.addEventListener('click', () => oppna(false));
bak.addEventListener('click', e => { if (e.target === bak) oppna(false); });
chrome.storage.onChanged.addListener(() => setTimeout(sprakText));

// Tjing byter sida utan att ladda om
const visaKnapp = () => {
  knapp.hidden = !/^\/event\//.test(location.pathname);
  if (knapp.hidden) { oppna(false); return; }
  // När anmälan är öppen har Tjing en fast knapp längst ner. Vår läggs ovanför den.
  let topp = innerHeight;
  document.elementsFromPoint(innerWidth / 2, innerHeight - 8).forEach(traff => {
    for (let el = traff; el && el !== document.body; el = el.parentElement) {
      const b = el.getBoundingClientRect();
      if (getComputedStyle(el).position === 'fixed' && b.height < innerHeight / 3 && b.width > innerWidth * 0.5) topp = Math.min(topp, b.top);
    }
  });
  knapp.style.marginBottom = Math.round(innerHeight - topp) + 'px';
};
visaKnapp();
setInterval(visaKnapp, 1000);

// Samma kod som i tilläggets ruta, men den letar i skuggroten i stället för i sidan
((document) => {
const form = document.getElementById('val');
const sprakval = document.getElementById('sprak');
const texter = [...document.querySelectorAll('[data-text]')].map(el => [el, el.textContent]);

// Först det som gäller allt, sedan ett avsnitt i taget: först listorna, sedan Groups.
// En rad är kryssrutor (kolumnernas id) eller en meny (namnet på valet).
const AVSNITT = [
  [null, [
    ['Fast rubrikrad i listor', ['fastRubrik']],
    ['Göm menyer vid skrollning (dator)', ['doljMenyer']]
  ]],
  ['Listor (Players, Teams, Stats, Standings)', [
    ['Rating i listor', 'listRating'],
    ['Visa även', ['klubb', 'listNummer']],
    ['Skillnad (+/−)', ['skillnad', 'skillnadOmvand']]
  ]],
  ['Grupper (Groups)', [
    ['Spelarnas rating', 'grupper'],
    ['Visa även', ['gruppKlubb', 'gruppNummer']]
  ]],
  ['Rondresultat (en rond under Results)', [
    ['Rating vid namnet', 'rondRating'],
    ['Visa även', ['rondKlubb', 'rondNummer']]
  ]],
  ['Bara i lagtävlingar', [
    ['Namn', 'namn'],
    ['Lagsnitt i listor', 'listsnitt'],
    ['Lagsnitt i grupper', ['gruppsnitt']]
  ]]
];
// Kryssrutor som inte är kolumner men delar rad
const EGNA = { gruppKlubb: 'Klubb', gruppNummer: 'PDGA-nummer', rondKlubb: 'Klubb', rondNummer: 'PDGA-nummer', listNummer: 'PDGA-nummer' };
const FORST = [['en', 'PDGA, annars Tjing'], ['tjing', 'Tjing, annars PDGA']];
const DOLD = [['ingen', 'Visa inte']];
const ALLA = [...FORST, ['bada', 'PDGA och Tjing'], ['baraPdga', 'Bara PDGA'], ['baraTjing', 'Bara Tjing'], ...DOLD];
const MENYER = {
  listRating: ALLA,
  namn: [['bada', 'Lagnamn och spelare'], ['spelare', 'Bara spelare'], ['tjing', 'Som på Tjing']],
  grupper: [...FORST, ...DOLD],
  rondRating: ALLA,
  listsnitt: [...FORST, ['baraPdga', 'Bara PDGA'], ['baraTjing', 'Bara Tjing'], ...DOLD]
};

function skapa(typ, klass, text) {
  const el = document.createElement(typ);
  if (klass) el.className = klass;
  if (text) el.textContent = oversatt(text);
  return el;
}

function spara(val, nytt) {
  Object.assign(val, nytt);
  visaGrund(val);
  chrome.storage.sync.set(nytt);
}

// Vad lagsnittet i grupperna bygger på beror på menyerna ovanför
function visaGrund(val) {
  const text = MENYER.listsnitt.find(([varde]) => varde === gruppsnittVal(val))[1];
  document.getElementById('grund').textContent = val.gruppsnitt ? `(${oversatt(text)})` : '';
}

function kryssruta(id, namn, val) {
  const k = KOLUMNER.find(x => x.id === id) || { namn: EGNA[id] || namn, kort: EGNA[id] };
  const label = skapa('label'), ruta = skapa('input');
  ruta.type = 'checkbox';
  ruta.name = id;
  ruta.checked = val[id];
  ruta.setAttribute('aria-label', oversatt(k.namn));
  label.title = oversatt(k.namn);
  ruta.addEventListener('change', () => {
    const nytt = { [id]: ruta.checked };
    if (ruta.checked && k.grupp) {
      KOLUMNER.filter(a => a.grupp === k.grupp && a !== k).forEach(a => {
        nytt[a.id] = false;
        form.elements[a.id].checked = false;
      });
    }
    spara(val, nytt);
  });
  if (id === 'gruppsnitt') {
    const grund = skapa('span', 'grund');
    grund.id = 'grund';
    label.append(grund);
  }
  label.append(ruta);
  if (k.kort) label.append(oversatt(k.kort));
  return label;
}

function meny(id, namn, val) {
  const el = skapa('select');
  el.id = id;
  el.setAttribute('aria-label', oversatt(namn));
  MENYER[id].forEach(([varde, text]) => {
    const o = skapa('option', '', text);
    o.value = varde;
    el.append(o);
  });
  el.value = val[id];
  el.addEventListener('change', () => spara(val, { [id]: el.value }));
  return el;
}

function rita(sparat) {
  const val = tolkaVal(sparat);
  valjSprak(val.sprak);
  document.documentElement.lang = engelska ? 'en' : 'sv';
  texter.forEach(([el, text]) => { el.textContent = oversatt(text); });
  sprakval.value = val.sprak;
  sprakval.setAttribute('aria-label', oversatt(sprakval.dataset.etikett));
  form.replaceChildren();
  AVSNITT.forEach(([rubrik, rader]) => {
    if (rubrik) form.append(skapa('h2', '', rubrik));
    rader.forEach(([namn, innehall]) => {
      const rad = skapa('div', 'rad');
      rad.append(skapa('span', '', namn), ...(Array.isArray(innehall) ? innehall.map(id => kryssruta(id, namn, val)) : [meny(innehall, namn, val)]));
      // Med en enda ruta går det att klicka på hela texten också
      if (Array.isArray(innehall) && innehall.length === 1) rad.firstChild.addEventListener('click', () => form.elements[innehall[0]].click());
      form.append(rad);
    });
  });
  visaGrund(val);
}

const las = () => chrome.storage.sync.get(STANDARDVAL, rita);
sprakval.addEventListener('change', () => chrome.storage.sync.set({ sprak: sprakval.value }, las));
las();

})({
  getElementById: id => rot.getElementById(id),
  querySelectorAll: s => rot.querySelectorAll(s),
  createElement: typ => window.document.createElement(typ),
  documentElement: ruta
});

})();
