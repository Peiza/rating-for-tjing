chrome.storage.sync.get(STANDARDVAL, val => {
  const form = document.getElementById('val');
  KOLUMNER.forEach((k, i) => {
    if (k.lagsnitt && !KOLUMNER[i - 1]?.lagsnitt) {
      const rubrik = document.createElement('h2');
      rubrik.textContent = 'Bara i lagtävlingar';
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
    label.append(ruta, k.namn);
    form.append(label);
  });
});
