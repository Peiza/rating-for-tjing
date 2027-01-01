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
