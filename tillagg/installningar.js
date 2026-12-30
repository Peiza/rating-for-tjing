const form = document.getElementById('val');
const sprakval = document.getElementById('sprak');
const gruppval = document.getElementById('grupper');
const gruppsnitt = document.getElementById('gruppsnitt');
const texter = [...document.querySelectorAll('[data-text]')].map(el => [el, el.textContent]);

function rita(val) {
  valjSprak(val.sprak);
  document.documentElement.lang = engelska ? 'en' : 'sv';
  texter.forEach(([el, text]) => { el.textContent = oversatt(text); });
  sprakval.value = val.sprak;
  sprakval.setAttribute('aria-label', oversatt(sprakval.dataset.etikett));
  gruppval.value = val.grupper;
  gruppsnitt.checked = val.gruppsnitt;
  form.replaceChildren();
  KOLUMNER.forEach((k, i) => {
    if (k.lagsnitt && !KOLUMNER[i - 1]?.lagsnitt) {
      const rubrik = document.createElement('h2');
      rubrik.textContent = oversatt('Bara i lagtävlingar');
      form.append(rubrik);
    }
    const label = document.createElement('label');
    const ruta = document.createElement('input');
    ruta.type = 'checkbox';
    ruta.name = k.id;
    ruta.checked = val[k.id];
    ruta.addEventListener('change', () => {
      const nytt = { [k.id]: ruta.checked };
      if (ruta.checked && k.grupp) {
        KOLUMNER.filter(a => a.grupp === k.grupp && a !== k).forEach(a => {
          nytt[a.id] = false;
          form.elements[a.id].checked = false;
        });
      }
      chrome.storage.sync.set(nytt);
    });
    label.append(ruta, oversatt(k.namn));
    form.append(label);
  });
}

const las = () => chrome.storage.sync.get(STANDARDVAL, rita);
gruppsnitt.addEventListener('change', () => chrome.storage.sync.set({ gruppsnitt: gruppsnitt.checked }));
gruppval.addEventListener('change', () => chrome.storage.sync.set({ grupper: gruppval.value }));
sprakval.addEventListener('change', () => chrome.storage.sync.set({ sprak: sprakval.value }, las));
las();
