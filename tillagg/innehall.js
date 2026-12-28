// Lägger till kolumner i spelar- och laglistorna på tjing.se.
// Tjings sida saknar stabila klassnamn. Raderna hittas därför via namnen i
// API-svaret, inte via CSS-klasser.
(() => {
  const API = 'https://api.tjing.se/graphql';
  const SIDA = /^\/event\/([0-9a-f-]{36})\/(players|teams)\/(confirmed|waitinglist)/i;
  const MAX_ALDER = 5 * 60 * 1000;   // hämta om efter fem minuter
  const OMFORSOK  = 30 * 1000;       // vänta minst så här länge efter fel/okänd rad

  let val = { ...STANDARDVAL };
  const cache = new Map();           // nyckel -> { tid, laddar, anmalningar }
  let timer = null;
  let sortering = null;              // { id, fallande, eventId } när vi sorterar, annars Tjings ordning
  let egenSida = -1;                 // smala tabellen: vilken av våra sidor som visas (-1 = Tjings)

  const normalisera = s => (s || '').normalize('NFC').replace(/\s+/g, ' ').trim();

  // ---------- Hämtning ----------

  async function fraga(query) {
    const svar = await fetch(API, {
      method: 'POST', credentials: 'omit',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query })
    });
    const json = await svar.json();
    if (json.errors || !json.data) throw new Error(json.errors?.[0]?.message || `HTTP ${svar.status}`);
    return json.data;
  }

  async function hamtaAnmalningar({ eventId, lag, status }, klassfalt = 'name type') {
    const falt   = lag ? 'eventTeamRegistrations' : 'eventRegistrations';
    const person = 'user { firstName lastName profile { pdgaNumber pdgaRating tjingRating } }';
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
    return {
      namn:     normalisera(lag ? a.team?.name : `${a.user?.firstName || ''} ${a.user?.lastName || ''}`),
      klass:    [a.division?.type, a.division?.name].map(normalisera).filter(Boolean),
      personer: users.filter(Boolean).map(u => u.profile || {})
    };
  }

  function dataFor(sida) {
    const nyckel = `${sida.eventId}|${sida.lag}|${sida.status}`;
    const post = cache.get(nyckel) || { tid: 0, laddar: false, rader: null };
    cache.set(nyckel, post);
    return post;
  }

  function ladda(sida, post) {
    if (post.laddar) return;
    post.laddar = true;
    post.tid = Date.now();
    hamtaAnmalningar(sida)
      // Klasskoden behövs bara för att skilja på namnar: klara oss utan den om API:et säger nej
      .catch(e => { if (/type/.test(e.message)) return hamtaAnmalningar(sida, 'name'); throw e; })
      .then(rader => { post.rader = rader; })
      .catch(e => console.warn('[Rating for Tjing]', e.message))
      .finally(() => { post.laddar = false; planera(); });
  }

  // ---------- Hitta rader ----------

  // En rad börjar med placering och namn, följt av minst två celler till
  function hittaRad(p) {
    let el = p.parentElement;
    for (let i = 0; el && i < 6; i++, el = el.parentElement) {
      if (el.children.length >= 4 && /^\d+$/.test(el.firstElementChild.textContent.trim())
          && !el.lastElementChild.contains(p)) return el;
    }
    return null;
  }

  const egna = el => [...el.children].filter(c => !c.classList.contains('xk-celler'));

  const ratingText = el => {
    const p = [...el.querySelectorAll('p')];
    return (p.length ? p : [el]).map(x => x.textContent.trim()).join('|');
  };
  const ratingFor = r => r.personer.map(p => String(p.tjingRating || '-')).join('|');

  // Samma namn kan finnas flera gånger: skilj på klass, PDGA-nummer och Tjing-rating.
  // Går det ändå inte att avgöra visas hellre ingenting än fel persons uppgifter.
  function valjRad(kandidater, rad) {
    if (kandidater.length === 1) return kandidater[0];
    const celler = egna(rad);
    let kvar = kandidater.filter(k => celler.some(c => k.klass.includes(normalisera(c.textContent))));
    for (const visar of [
      (k, c) => k.personer.some(p => p.pdgaNumber && c.textContent.trim() === String(p.pdgaNumber)),
      (k, c) => ratingText(c) === ratingFor(k)
    ]) {
      if (kvar.length < 2) break;
      const traff = kvar.filter(k => celler.some(c => visar(k, c)));
      if (traff.length) kvar = traff;
    }
    return kvar.length === 1 ? kvar[0] : null;
  }

  // Var texten faktiskt syns (null om cellen är tom eller dold)
  function textRuta(el) {
    if (!el) return null;
    let ruta = null;
    const noder = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (noder.nextNode()) {
      if (!noder.currentNode.data.trim() || getComputedStyle(noder.currentNode.parentElement).visibility === 'hidden') continue;
      const r = document.createRange();
      r.selectNodeContents(noder.currentNode);
      const b = r.getBoundingClientRect();
      if (b.width === 0) continue;
      ruta = ruta ? { left: Math.min(ruta.left, b.left), right: Math.max(ruta.right, b.right) }
                  : { left: b.left, right: b.right };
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
        if (data.klass.includes(normalisera(cell.textContent))) klassTraff[i]++;
        if (data.personer.some(p => p.tjingRating) && ratingText(cell) === ratingFor(data)) ratingTraff[i]++;
      });
    }
    const basta = lista => (Math.max(...lista) > 0 ? lista.indexOf(Math.max(...lista)) : -1);
    const bred   = !!huvud && egnaRubriker(huvud).filter(textRuta).length >= 3;
    const rating = basta(ratingTraff);
    const klass  = basta(klassTraff);
    const namn   = egna(forsta).findIndex(c => c.contains(rader[0].p));
    let ankare;
    if (bred) ankare = rating > namn ? rating : klass;
    else ankare = synlig.slice(0, synlig.lastIndexOf(true)).lastIndexOf(true);
    if (ankare <= namn) ankare = namn + 1;
    const harRating = rating > namn || (!bred && !!huvud && egnaRubriker(huvud).some(r => textRuta(r) && /^\s*tjing/i.test(r.textContent)));
    return { huvud, bred, namn, ankare, nasta: synlig.indexOf(true, ankare + 1), harRating };
  }

  const egnaRubriker = huvud => [...huvud.children].filter(c => !/\bxk-/.test(c.className));

  // ---------- Rita ----------

  function skapa(typ, klass, text) {
    const el = document.createElement(typ);
    if (klass) el.className = klass;
    if (text != null) el.textContent = text;
    return el;
  }

  function byggCeller(data, kolumner) {
    const holder = skapa('div', 'xk-celler');
    kolumner.forEach(k => {
      const cell = skapa('div', 'xk-cell');
      cell.style.width = k.bredd + 'px';
      (data?.personer || []).forEach(p => {
        const tal = k.tal(p);
        cell.append(skapa('span', 'xk-varde', tal == null ? '–' : k.visa(tal)));
      });
      holder.append(cell);
    });
    return holder;
  }

  // Ändrar Tjings egna element, men minns vad som stod där innan
  const original = new WeakMap();

  function satt(el, stil, varde) {
    const minne = original.get(el) || {};
    if (!(stil in minne)) minne[stil] = el.style.getPropertyValue(stil);
    original.set(el, minne);
    el.dataset.xk = '';
    el.style.setProperty(stil, varde);
  }

  function aterstall() {
    document.querySelectorAll('[data-xk]').forEach(el => {
      for (const [stil, varde] of Object.entries(original.get(el) || {})) {
        if (varde) el.style.setProperty(stil, varde);
        else el.style.removeProperty(stil);
      }
      original.delete(el);
      delete el.dataset.xk;
    });
    document.querySelectorAll('[data-xk-nr]').forEach(el => delete el.dataset.xkNr);
  }

  function rensa() {
    document.querySelectorAll('.xk-celler, .xk-rubriker, .xk-nav, .xk-etikett').forEach(e => e.remove());
    aterstall();
  }

  function rita() {
    try {
      ritaOm();
    } catch (e) {
      console.warn('[Rating for Tjing]', e);
      rensa();
    }
  }

  function ritaOm() {
    const m = location.pathname.match(SIDA);
    const valda = KOLUMNER.filter(k => val[k.id]);
    if (!m || valda.length === 0) { rensa(); return; }

    const sida = { eventId: m[1], lag: m[2] === 'teams', status: m[3] === 'confirmed' ? 'ACCEPTED' : 'PENDING' };
    const post = dataFor(sida);
    const alder = Date.now() - post.tid;
    if (alder > (post.rader ? MAX_ALDER : OMFORSOK)) ladda(sida, post);
    if (!post.rader) return;

    const perNamn = new Map();
    post.rader.forEach(r => perNamn.set(r.namn, [...(perNamn.get(r.namn) || []), r]));

    const rader = [];
    const klara = new Set();
    document.querySelectorAll('p').forEach(p => {
      const kandidater = perNamn.get(normalisera(p.textContent));
      const rad = kandidater && hittaRad(p);
      if (!rad || klara.has(rad)) return;
      klara.add(rad);
      rader.push({ rad, p, data: valjRad(kandidater, rad) });
    });
    if (rader.length === 0) return;

    // Rader som saknas i datan, t.ex. någon som just anmält sig: håll kolumnerna i linje
    const okanda = [...rader[0].rad.parentElement.children].filter(r => !klara.has(r) && r.children.length >= 4);
    okanda.forEach(rad => rader.push({ rad, data: null }));
    if (okanda.length && alder > OMFORSOK) ladda(sida, post);

    // Mät alltid Tjings ursprungliga layout, utan våra förskjutningar.
    // Allt sker i samma steg, så inget hinner blinka till.
    aterstall();
    const tabell = lasTabell(rader);
    const kolumner = valda.map(k => (tabell.bred ? { ...k, bredd: k.breddBred } : k));
    if (sortering && (sortering.eventId !== sida.eventId || !kolumner.some(k => k.id === sortering.id))) sortering = null;
    aktuelltEvent = sida.eventId;
    if (tabell.huvud) lyssnaPaRubriker(tabell.huvud);
    if (sortering) sortera(rader, tabell, kolumner.find(k => k.id === sortering.id));
    if (tabell.bred) {
      document.querySelectorAll('.xk-nav, .xk-etikett').forEach(e => e.remove());
      placera(rader, tabell, kolumner);
    } else {
      document.querySelectorAll('.xk-rubriker').forEach(e => e.remove());
      bladdra(rader, tabell, kolumner);
    }
  }

  // ---------- Sortering ----------

  let aktuelltEvent = null;
  const lyssnar = new WeakSet();

  function snitt(data, k) {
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
      const nr = rad.firstElementChild;
      satt(nr, '--xk-storlek', getComputedStyle(nr).fontSize);
      nr.dataset.xkNr = i + 1;
    });
    if (t.huvud) tjingSortering(t.huvud).forEach(r => satt(r, 'opacity', '0.5'));
  }

  // Den av Tjings rubriker som har en sorteringspil (pilarna längst till höger räknas inte)
  function tjingSortering(huvud) {
    const kant = huvud.getBoundingClientRect().right;
    return egnaRubriker(huvud).filter(r => textRuta(r) &&
      [...r.querySelectorAll('svg, img')].some(s => { const b = s.getBoundingClientRect(); return b.width > 0 && b.left < kant - 90; }));
  }

  function vaxlaSortering(id) {
    sortering = { id, eventId: aktuelltEvent, fallande: sortering?.id === id ? !sortering.fallande : true };
    rita();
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

  const pil = k => (sortering?.id === k.id ? (sortering.fallande ? ' ↓' : ' ↑') : '');

  function rubrikKnapp(k, klass, text) {
    const b = skapa('button', klass + ' xk-sort' + (pil(k) ? ' xk-aktiv' : ''), text + pil(k));
    b.type = 'button';
    b.setAttribute('aria-label', `Sortera på ${k.namnSmal || k.namn}`);
    b.addEventListener('click', e => { e.stopPropagation(); vaxlaSortering(k.id); });
    return b;
  }

  // ---------- Smal tabell: en kolumn i taget, med pilar ----------

  // Tjing visar en kolumn åt gången och Tjing-ratingen är sist. Våra kolumner
  // blir extra sidor efter den. Pilarna ersätts bara på de sidorna, i övrigt
  // sköter Tjings egna pilar bläddringen.
  function bladdra(rader, t, kolumner) {
    if (!t.harRating || !t.huvud) { egenSida = -1; rensa(); return; }
    egenSida = Math.min(egenSida, kolumner.length - 1);
    ritaPilar(t.huvud, kolumner);

    if (egenSida < 0) {
      document.querySelectorAll('.xk-celler').forEach(e => e.remove());
      return;
    }
    const k = kolumner[egenSida];
    const rutor = i => rader.map(r => textRuta(egna(r.rad)[i])).filter(Boolean);
    const start = Math.round(Math.max(...rutor(t.nasta).map(b => b.right)) + 4 - k.bredd);
    const flytt = Math.ceil(Math.max(0, Math.max(...rutor(t.ankare).map(b => b.right)) + 10 - start));

    rader.forEach(({ rad, data }) => {
      const celler = egna(rad);
      dolj(celler[t.nasta]);
      if (flytt) skjut(celler[t.namn], celler.slice(t.namn + 1, t.ankare + 1), flytt);
      sattCeller(rad, data, [k], false, start);
    });
  }

  function dolj(el) {
    if (el) satt(el, 'visibility', 'hidden');
  }

  function ritaPilar(huvud, kolumner) {
    const kant = huvud.getBoundingClientRect().right;
    // Tjings egna pilar ligger längst till höger (saknas i laglistor)
    const pilar = egnaRubriker(huvud).flatMap(r => [...r.querySelectorAll('svg, img')])
      .filter(s => { const b = s.getBoundingClientRect(); return b.width > 0 && b.left > kant - 90; });
    const tjingBakat = pilar.length >= 2 ? pilar[pilar.length - 2] : null;

    const signatur = [egenSida, kolumner.map(k => k.id + pil(k)), !!tjingBakat].join();
    let nav = huvud.querySelector(':scope > .xk-nav');
    if (!nav || nav.dataset.signatur !== signatur) {
      huvud.querySelectorAll(':scope > .xk-nav, :scope > .xk-etikett').forEach(e => e.remove());
      if (egenSida >= 0) {
        const k = kolumner[egenSida];
        huvud.append(rubrikKnapp(k, 'xk-etikett', k.namnSmal || k.namn));
      }
      nav = skapa('div', 'xk-nav');
      nav.dataset.signatur = signatur;
      const knapp = (tecken, namn, aktiv, gor) => {
        const b = skapa('button', 'xk-pil', tecken);
        b.type = 'button';
        b.setAttribute('aria-label', namn);
        b.disabled = !aktiv;
        b.addEventListener('click', e => { e.stopPropagation(); gor(); });
        nav.append(b);
      };
      const ga = steg => { egenSida += steg; rita(); };
      knapp('‹', 'Föregående kolumn', egenSida >= 0 || tjingBakat, () => {
        if (egenSida >= 0) ga(-1);
        else {
          nav.remove();   // Tjings egna pilar tar över direkt
          tjingBakat.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
          planera();
        }
      });
      knapp('›', 'Nästa kolumn', egenSida < kolumner.length - 1, () => ga(1));
      huvud.append(nav);
    }
    const stil = getComputedStyle(huvud);
    if (stil.position === 'static') huvud.style.position = 'relative';
    nav.style.backgroundColor = stil.backgroundColor;
    nav.style.borderRadius = `0 ${stil.borderTopRightRadius} ${stil.borderBottomRightRadius} 0`;
    if (egenSida >= 0) egnaRubriker(huvud).forEach(dolj);
  }

  // ---------- Bred tabell: alla kolumner bredvid varandra ----------

  function placera(rader, t, kolumner) {
    const LUFT = 12;
    const bredd = kolumner.reduce((summa, k) => summa + k.bredd, 0);
    const rutor = i => rader.map(r => textRuta(egna(r.rad)[i])).filter(Boolean);
    const forsta = rader[0].rad.getBoundingClientRect();

    let vanster = Math.max(...rutor(t.ankare).map(b => b.right));
    let hoger = t.nasta < 0 ? forsta.right : Math.min(...rutor(t.nasta).map(b => b.left));

    // Rubrikerna i den breda tabellen kan vara bredare än värdena under
    const rubriker = egnaRubriker(t.huvud).filter(textRuta);
    const x = Math.min(...rutor(t.ankare).map(b => b.left));
    const avstand = rubriker.map(r => { const b = textRuta(r); return b ? Math.abs(b.left - x) : Infinity; });
    const rubrikIndex = avstand.indexOf(Math.min(...avstand));
    // Hela elementet räknas, så att sorteringspilen får plats
    const inre = [...rubriker[rubrikIndex].children].map(c => c.getBoundingClientRect().right);
    vanster = Math.max(vanster, textRuta(rubriker[rubrikIndex]).right, ...inre.filter(r => r < hoger));
    const nasta = rubriker.slice(rubrikIndex + 1).map(textRuta).find(Boolean);
    if (nasta) hoger = Math.min(hoger, nasta.left);

    // Räcker inte luckan flyttas kolumnerna till vänster om den, på namnets bekostnad
    const flytt = Math.ceil(Math.max(0, bredd + 2 * LUFT - (hoger - vanster)));
    const start = Math.round(vanster + LUFT - flytt);

    rader.forEach(({ rad, data }) => {
      const celler = egna(rad);
      if (flytt) skjut(celler[t.namn], celler.slice(t.namn + 1, t.ankare + 1), flytt);
      sattCeller(rad, data, kolumner, true, start);
    });

    if (flytt) {
      const namnX = textRuta(egna(rader[0].rad)[t.namn]).left;
      const mitten = rubriker.slice(0, rubrikIndex + 1).filter(r => (textRuta(r)?.left || 0) > namnX + 40);
      skjut(null, mitten, flytt);
    }
    ritaRubriker(t, kolumner, start);
  }

  function sattCeller(rad, data, kolumner, bred, start) {
    if (getComputedStyle(rad).position === 'static') rad.style.position = 'relative';
    const nya = byggCeller(data, kolumner);
    nya.classList.toggle('xk-bred', bred);
    let holder = rad.querySelector(':scope > .xk-celler');
    if (!holder || holder.innerHTML !== nya.innerHTML || holder.className !== nya.className) {
      holder?.remove();
      holder = nya;
      rad.insertBefore(holder, egna(rad).pop());
    }
    holder.style.left = start - Math.round(rad.getBoundingClientRect().left) + 'px';
  }

  function skjut(namn, celler, px) {
    if (namn) {
      satt(namn, 'box-sizing', 'border-box');
      satt(namn, 'padding-right', px + 'px');
    }
    celler.forEach(c => satt(c, 'transform', `translateX(-${px}px)`));
  }

  function ritaRubriker(t, kolumner, start) {
    let el = t.huvud.querySelector(':scope > .xk-rubriker');
    const signatur = kolumner.map(k => k.id + pil(k)).join();
    if (!el || el.dataset.signatur !== signatur) {
      el?.remove();
      el = skapa('div', 'xk-rubriker xk-bred');
      el.dataset.signatur = signatur;
      kolumner.forEach(k => {
        const r = rubrikKnapp(k, 'xk-rubrik', k.rubrik);
        r.style.width = k.bredd + 'px';
        r.title = k.namn;
        el.append(r);
      });
      // Samma utseende som Tjings egna rubriker
      const mall = getComputedStyle(egnaRubriker(t.huvud).find(textRuta));
      ['color', 'fontSize', 'fontWeight'].forEach(s => { el.style[s] = mall[s]; });
      t.huvud.append(el);
    }
    if (getComputedStyle(t.huvud).position === 'static') t.huvud.style.position = 'relative';
    el.style.left = start - Math.round(t.huvud.getBoundingClientRect().left) + 'px';
  }

  // ---------- Start ----------

  function planera() {
    clearTimeout(timer);
    timer = setTimeout(rita, 80);
  }

  chrome.storage.sync.get(STANDARDVAL, sparat => { val = sparat; planera(); });
  chrome.storage.onChanged.addListener(andringar => {
    for (const [id, a] of Object.entries(andringar)) if (id in STANDARDVAL) val[id] = a.newValue ?? STANDARDVAL[id];
    planera();
  });
  new MutationObserver(planera).observe(document.body, { childList: true, subtree: true, characterData: true });
  addEventListener('resize', planera);
  document.fonts?.ready.then(planera);
})();
