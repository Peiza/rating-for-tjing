// Lägger till kolumner i spelar- och laglistorna på tjing.se.
// Tjings sida saknar stabila klassnamn. Raderna hittas därför via namnen i
// API-svaret, inte via CSS-klasser.
(() => {
  const API = 'https://api.tjing.se/graphql';
  const SIDA = /^\/event\/([0-9a-f-]{36})\/(players|teams)\/(confirmed|waitinglist)/i;
  const MAX_ALDER = 5 * 60 * 1000;   // hämta om efter fem minuter
  const OMFORSOK  = 30 * 1000;       // vänta minst så här länge efter fel/okänd rad

  let val = { ...STANDARDVAL };
  const observator = new MutationObserver(planera);
  const cache = new Map();           // nyckel -> { tid, laddar, anmalningar }
  let timer = null;
  let tabellYta = null;              // Tjings tabell, med rubrikrad och rader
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
      personer: users.filter(Boolean)
        .map(u => ({ ...u.profile, namn: normalisera(`${u.firstName || ''} ${u.lastName || ''}`) }))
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

  // Bara den text som syns. Tjing har ibland dold text i samma element.
  function synligText(el) {
    let text = '';
    const noder = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (noder.nextNode()) {
      const r = document.createRange();
      r.selectNodeContents(noder.currentNode);
      if (r.getClientRects().length) text += noder.currentNode.data;
    }
    return normalisera(text);
  }

  const arNummer = el => /^\d+[.:]?$/.test(synligText(el));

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

  const egna = el => [...el.children].filter(c => !c.classList.contains('xk-celler'));

  const ratingText = el => {
    const p = [...el.querySelectorAll('p')];
    return (p.length ? p : [el]).map(x => synligText(x) || x.textContent.trim()).join('|');
  };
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

  // Samma namn kan finnas flera gånger: skilj på klass, PDGA-nummer och Tjing-rating.
  // Går det ändå inte att avgöra visas hellre ingenting än fel persons uppgifter.
  function valjRad(kandidater, rad) {
    if (kandidater.length === 1) return kandidater[0];
    const celler = egna(rad);
    let kvar = kandidater.filter(k => celler.some(c => k.klass.includes(synligText(c))));
    for (const visar of [
      (k, c) => k.personer.some(p => p.pdgaNumber && c.textContent.trim() === String(p.pdgaNumber)),
      (k, c) => harRatingen(c, k)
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
      if (!noder.currentNode.data.trim()) continue;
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
    return { visar: visadRating(huvud, bred), huvud, bred, namn, klass, ankare, nasta: synlig.indexOf(true, ankare + 1), harRating };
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

  function byggCeller(data, kolumner) {
    const holder = skapa('xk-celler', 'xk-celler');
    kolumner.forEach(k => {
      const cell = skapa('div', 'xk-cell');
      cell.style.width = k.bredd + 'px';
      const tal = (data?.personer || []).map(k.tal);
      if (k.lagsnitt && tal.length) {
        // Stjärna när snittet inte bygger på hela laget
        const varde = snitt(data, k);
        const saknas = tal.includes(null);
        cell.append(skapa('span', 'xk-varde', varde == null ? '–' : k.visa(Math.round(varde)) + (saknas ? '*' : '')));
      } else {
        tal.forEach(t => cell.append(skapa('span', 'xk-varde', t == null ? '–' : k.visa(t))));
      }
      // Lag: visa vem som har vad när man håller musen över siffrorna
      if (data?.personer.length > 1) {
        cell.title = data.personer.map(p => `${p.namn}: PDGA ${p.pdgaRating || '–'}, Tjing ${p.tjingRating || '–'}`).join('\n');
      }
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

  function aterstall() {
    const andrade = [...document.querySelectorAll('[data-xk]')].map(el => [el, original.get(el) || {}]);
    const tillbaka = (el, stil, varde) => (varde ? el.style.setProperty(stil, varde) : el.style.removeProperty(stil));
    andrade.forEach(([el, minne]) => {
      Object.keys(minne).filter(s => s !== 'transition').forEach(s => tillbaka(el, s, minne[s]));
      original.delete(el);
      delete el.dataset.xk;
    });
    document.querySelectorAll('[data-xk-nr]').forEach(el => delete el.dataset.xkNr);
    // Låt återställningen slå igenom innan Tjings övergångar slås på igen, annars
    // mäter vi mitt i en animation och tror att synlig text är dold
    if (andrade.length) document.body.offsetWidth;
    andrade.forEach(([el, minne]) => { getComputedStyle(el).opacity; tillbaka(el, 'transition', minne.transition); });
  }

  function rensa() {
    document.querySelectorAll('.xk-celler, .xk-rubriker, .xk-nav, .xk-etikett').forEach(e => e.remove());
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
      const namn = post.rader[0].namn;
      let el = [...document.querySelectorAll('body *')].filter(e => e.textContent.includes(namn)).pop();
      while (el?.parentElement && !(el.previousElementSibling && el.children.length > 1 && el.children[0].children.length > 1)) el = el.parentElement;
      const kod = e => (e ? e.outerHTML.slice(0, 2500) : 'saknas');
      console.warn('[Rating for Tjing] Kolumnen syns inte. ' + [
        `Hämtade: ${post.rader.length}. Ritade: ${document.querySelectorAll('.xk-celler').length}. Fönster: ${innerWidth}.`,
        `RUBRIK: ${kod(el?.previousElementSibling)}`, `RAD: ${kod(el?.children[0])}`].join('\n'));
    }, 4000);
  }

  function rita() {
    try {
      ritaOm();
    } catch (e) {
      console.warn('[Rating for Tjing]', e);
      rensa();
    } finally {
      observator.takeRecords();   // våra egna ändringar ska inte väcka oss igen
    }
  }

  function ritaOm() {
    const m = location.pathname.match(SIDA);
    const valda = KOLUMNER.filter(k => val[k.id] && (!k.lagsnitt || m?.[2].toLowerCase() === 'teams'));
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
    hittaNamn(perNamn).forEach((namn, p) => {
      const rad = hittaRad(p);
      if (!rad || klara.has(rad)) return;
      klara.add(rad);
      rader.push({ rad, p, data: valjRad(perNamn.get(namn), rad) });
    });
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
    // Lägg till den rating som saknas, inte den som Tjing redan visar
    const saknade = valda.filter(k => !k.rating || k.rating !== tabell.visar);
    // Här är det meningen att inget extra syns, så då behövs ingen ledtråd i konsolen
    if (saknade.length === 0 || (!tabell.bred && innerWidth < 1000)) post.felsokt = true;
    if (saknade.length === 0) { egenSida = -1; sortering = null; rensa(); return; }
    // Lag: samma ordning som Tjings siffror, lägst först och de utan rating sist
    const falt = tabell.visar === 'pdga' ? 'pdgaRating' : 'tjingRating';
    rader.forEach(r => r.data?.personer.sort((a, b) => (a[falt] || Infinity) - (b[falt] || Infinity) || 0));
    const kolumner = saknade.map(k => (tabell.bred ? { ...k, bredd: rubrikBredd(k.rubrik, tabell.huvud) } : k));
    if (sortering && (sortering.eventId !== sida.eventId || !kolumner.some(k => k.id === sortering.id))) sortering = null;
    aktuelltEvent = sida.eventId;
    if (tabell.huvud) {
      lyssnaPaRubriker(tabell.huvud);
      lasVridning(tabell.huvud);
    }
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
  function rubrikBredd(text, huvud) {
    const s = getComputedStyle(textElement(egnaRubriker(huvud).filter(textRuta).pop()));
    duk.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    const sparr = (parseFloat(s.letterSpacing) || 0) * text.length;
    return Math.ceil(duk.measureText(text).width + sparr) + 8 + 12 + 16;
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

  function rubrikKnapp(k, klass, text) {
    // div i stället för button, så att Tjings knappstil inte slår igenom
    const b = skapa('div', klass + ' xk-sort', text);
    b.style.color = pil(k) ? MORK : GRA;
    if (pil(k)) {
      b.dataset.pil = pil(k);
      const svg = ikon('M6 .3V11M1.05 6.05 6 11l4.95-4.95', 'xk-sortpil', '0 0 12 13');
      const upp = pil(k) === '↑';
      if (upp) svg.style.transform = 'rotate(180deg)';
      b.append(svg);
      if (vrid) vridPil(svg, upp);
    }
    b.tabIndex = 0;
    b.setAttribute('role', 'button');
    b.setAttribute('aria-label', `Sortera på ${k.namnSmal || k.namn}`);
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
      sattCeller(rad, data, [k], false, start, t.klass);
    });
  }

  function dolj(el) {
    if (!el) return;
    // opacity i stället för visibility: ärvs inte, så barnens egna övergångar stör inte mätningen
    satt(el, 'opacity', '0');
    satt(el, 'pointer-events', 'none');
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
        const b = skapa('button', 'xk-pil');
        b.append(ikon(tecken, 'xk-chevron'));
        b.type = 'button';
        b.setAttribute('aria-label', namn);
        b.disabled = !aktiv;
        b.addEventListener('click', e => { e.stopPropagation(); gor(); });
        nav.append(b);
      };
      const ga = steg => { egenSida += steg; rita(); };
      knapp('M10 3 5 8l5 5', 'Föregående kolumn', egenSida >= 0 || tjingBakat, () => {
        if (egenSida >= 0) ga(-1);
        else {
          nav.remove();   // Tjings egna pilar tar över direkt
          tjingBakat.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
          planera();
        }
      });
      knapp('M6 3l5 5-5 5', 'Nästa kolumn', egenSida < kolumner.length - 1, () => ga(1));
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
      sattCeller(rad, data, kolumner, true, start, t.klass);
    });

    if (flytt) {
      const namnX = textRuta(egna(rader[0].rad)[t.namn]).left;
      const mitten = rubriker.slice(0, rubrikIndex + 1).filter(r => (textRuta(r)?.left || 0) > namnX + 40);
      skjut(null, mitten, flytt);
    }
    ritaRubriker(t, kolumner, start);
  }

  function sattCeller(rad, data, kolumner, bred, start, klassIndex) {
    if (getComputedStyle(rad).position === 'static') rad.style.position = 'relative';
    const nya = byggCeller(data, kolumner);
    kopieraText(egna(rad)[klassIndex] || rad, nya);   // samma typsnitt som klassen i raden
    nya.classList.toggle('xk-bred', bred);
    let holder = rad.querySelector(':scope > .xk-celler');
    if (!holder || holder.innerHTML !== nya.innerHTML || holder.className !== nya.className) {
      holder?.remove();
      holder = nya;
      rad.insertBefore(holder, egna(rad).pop());
    }
    holder.style.left = start - Math.round(rad.getBoundingClientRect().left) + 'px';
    // Lag med tre eller fler: tätare rader, och högre rad bara om det ändå inte räcker
    const antal = Math.max(...[...holder.children].map(c => c.children.length));
    const hojd = rad.clientHeight;
    const radhojd = antal < 3 ? 30 : Math.max(20, Math.min(30, Math.floor((hojd - 12) / antal)));
    holder.style.setProperty('--xk-radhojd', radhojd + 'px');
    if (antal * radhojd > hojd) satt(rad, 'min-height', antal * radhojd + 8 + 'px');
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
      el = skapa('xk-rubriker', 'xk-rubriker xk-bred');
      el.dataset.signatur = signatur;
      kolumner.forEach(k => {
        const r = rubrikKnapp(k, 'xk-rubrik', k.rubrik);
        r.style.width = k.bredd + 'px';
        r.title = k.namn;
        el.append(r);
      });
      t.huvud.append(el);
    }
    if (getComputedStyle(t.huvud).position === 'static') t.huvud.style.position = 'relative';
    const mall = egnaRubriker(t.huvud).filter(textRuta).pop();
    kopieraText(mall, el);
    el.style.left = start - Math.round(t.huvud.getBoundingClientRect().left) + 'px';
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

  chrome.storage.sync.get(STANDARDVAL, sparat => { val = sparat; planera(); });
  chrome.storage.onChanged.addListener(andringar => {
    for (const [id, a] of Object.entries(andringar)) if (id in STANDARDVAL) val[id] = a.newValue ?? STANDARDVAL[id];
    planera();
  });
  // Tjing har alla kolumner kvar i sidan och byter genom att dölja och visa dem.
  // Därför räcker det inte att lyssna på nya element, även class och style behövs.
  observator.observe(document.body, {
    childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ['class', 'style', 'hidden']
  });
  addEventListener('resize', planera);
  // Animerar Tjing listan mäter vi om när det är klart
  document.addEventListener('transitionend', e => { if (tabellYta?.contains(e.target)) planera(); }, true);
  document.fonts?.ready.then(planera);
})();
