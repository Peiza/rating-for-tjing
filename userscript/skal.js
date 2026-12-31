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
const CSS_TEXT = /*=CSS=*/;
if (typeof GM !== 'undefined' && GM.addStyle) Promise.resolve(GM.addStyle(CSS_TEXT)).catch(() => laggTillStil(CSS_TEXT));
else laggTillStil(CSS_TEXT);

// ---------- Tillägget ----------

/*=KOLUMNER=*/

/*=INNEHALL=*/

// ---------- Inställningarna ----------

// En knapp nere till höger på tävlingssidorna. Allt ligger i en egen skuggrot, så att
// Tjings stilar inte påverkar rutan och rutan inte påverkar Tjing.
const vard = document.createElement('xk-installningar');
const rot = vard.attachShadow({ mode: 'open' });
rot.innerHTML = `<style>${/*=STIL=*/}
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
<div class="bak" hidden><div class="ruta" role="dialog" aria-modal="true">${/*=KROPP=*/}<button class="klar" type="button"></button></div></div>`;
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
lyssnare.push(() => setTimeout(sprakText));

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
/*=INSTALLNINGAR=*/
})({
  getElementById: id => rot.getElementById(id),
  querySelectorAll: s => rot.querySelectorAll(s),
  createElement: typ => window.document.createElement(typ),
  documentElement: ruta
});
})();
