// Byggd av userscript/bygg.py av panel.js och installningar.*. Ändra där, inte här.
(() => {
'use strict';
if (!/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) return;

// Inställningarna i sidan: en knapp och en ruta nerifrån. Används av userscriptet och av
// tillägget på mobilen, där webbläsarna gömmer tilläggets egen ruta.

// En knapp nere till höger på tävlingssidorna. Allt ligger i en egen skuggrot, så att
// Tjings stilar inte påverkar rutan och rutan inte påverkar Tjing.
const vard = document.createElement('xk-installningar');
const rot = vard.attachShadow({ mode: 'open' });
const mall = new DOMParser().parseFromString(`<style>${"\n  :host { color-scheme: light dark; }\n  .ruta { font: 14px/1.35 system-ui, sans-serif; margin: 0; padding: 12px 14px; min-width: 352px; max-width: 420px; }\n  header { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 4px; }\n  h1 { font-size: 16px; margin: 0; }\n  h2 { font-size: 13px; margin: 9px 0 0; padding-top: 9px; border-top: 1px solid color-mix(in srgb, currentColor 15%, transparent); }\n  .rad { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 0 12px; min-height: 31px; }\n  .rad > :first-child { margin-right: auto; }\n  .rad:first-child { margin-top: 9px; padding-top: 5px; border-top: 1px solid color-mix(in srgb, currentColor 15%, transparent); }\n  label { display: flex; align-items: center; gap: 6px; padding: 5px 0; cursor: pointer; }\n  .sprak { font-size: 13px; padding: 0; }\n  input { width: 17px; height: 17px; margin: 0; flex: none; accent-color: #0f766e; }\n  select { font: inherit; font-size: 13px; padding: 2px 4px; }\n  .intro { margin: 0 0 4px; font-size: 13px; opacity: .75; }\n  .grund { font-size: 13px; opacity: .75; }\n  .fot { margin: 5px 0 0; font-size: 12px; opacity: .75; }\n  .stod { display: flex; align-items: center; gap: 8px; margin: 9px 0; padding: 8px 0; font-size: 13px; border: solid color-mix(in srgb, currentColor 15%, transparent); border-width: 1px 0; }\n  .stod svg { width: 18px; height: 18px; flex: none; }\n  a { color: #0f766e; }\n  @media (prefers-color-scheme: dark) { a { color: #5eead4; } }\n"}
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
<div class="bak" hidden><div class="ruta" role="dialog" aria-modal="true">${"<header>\n  <h1 data-text>Inställningar<\/h1>\n  <label class=\"sprak\"><span data-text>Språk<\/span> <select id=\"sprak\" data-etikett=\"Språk\">\n    <option value=\"auto\" data-text>Automatiskt<\/option>\n    <option value=\"sv\" lang=\"sv\">Svenska<\/option>\n    <option value=\"en\" lang=\"en\">English<\/option>\n  <\/select><\/label>\n<\/header>\n<p class=\"intro\" data-text>Listor är Players, Teams, Results och Stats på tjing.se. Ändringar syns direkt.<\/p>\n<form id=\"val\"><\/form>\n<p class=\"fot\" data-text>* efter ett snitt: någon i laget saknar rating.<\/p>\n<p class=\"fot\" data-text>R i en stjärna: snitt av både PDGA och Tjing.<\/p>\n<p class=\"stod\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linejoin=\"round\"/><path d=\"M16 11h1.5a2.5 2.5 0 0 1 0 5H16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"/><path d=\"M8 3.5c-.8 1 .8 1.8 0 3M12 3.5c-.8 1 .8 1.8 0 3\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\"/><\/svg><span><span data-text>Gillar du tillägget?<\/span> <a href=\"https://ko-fi.com/peiza\" target=\"_blank\" rel=\"noopener noreferrer\" data-text>Bjud mig på en kaffe<\/a><\/span><\/p>\n<p class=\"fot\" data-text>Inofficiellt tillägg, utan koppling till Tjing.<\/p>"}<button class="klar" type="button"></button></div></div>`, 'text/html');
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

// Först det som gäller allt, sedan två avsnitt med samma upplägg: först listorna, sedan Groups.
// En rad är kryssrutor (kolumnernas id) eller en meny (namnet på valet).
const AVSNITT = [
  [null, [
    ['Fast rubrikrad i listor', ['fastRubrik']],
    ['Göm menyer vid skrollning (dator)', ['doljMenyer']]
  ]],
  ['Spelarnas rating', [
    ['Visa i listor', ['pdgaRating', 'tjingRating']],
    ['Skillnad (+/−)', ['skillnad', 'skillnadOmvand']],
    ['Visa i grupper (Groups)', 'grupper']
  ]],
  ['Bara i lagtävlingar', [
    ['Namn', 'namn'],
    ['Lagsnitt i listor', 'listsnitt'],
    ['Lagsnitt i grupper (Groups)', ['gruppsnitt']]
  ]]
];
const FORST = [['en', 'PDGA, annars Tjing'], ['tjing', 'Tjing, annars PDGA']];
const DOLD = [['ingen', 'Visa inte']];
const MENYER = {
  namn: [['bada', 'Lagnamn och spelare'], ['spelare', 'Bara spelare'], ['tjing', 'Som på Tjing']],
  grupper: [...FORST, ...DOLD],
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
  const k = KOLUMNER.find(x => x.id === id) || { namn };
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
