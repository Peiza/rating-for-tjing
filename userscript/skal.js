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

/*=PANEL=*/
})();
