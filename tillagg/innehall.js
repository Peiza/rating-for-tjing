// Lägger till kolumner i spelar- och laglistorna på tjing.se.
// Tjings sida saknar stabila klassnamn. Raderna hittas därför via namnen i
// API-svaret, inte via CSS-klasser.
(() => {
  const API = 'https://api.tjing.se/graphql';
  const SIDA = /^\/event\/([0-9a-f-]{36})\/(players|teams)\/(confirmed|waitinglist)/i;
  // Ställningen, för alla klasser eller en i taget. Rondvyn har hålresultaten i en egen
  // tabell bredvid, med samma radhöjd, och lämnas därför orörd.
  const RESULTAT = /^\/event\/([0-9a-f-]{36})\/results(?:\/[0-9a-f-]{36})?\/?$/i;
  // Grupperna, en rond i taget
  const GRUPPER = /^\/event\/([0-9a-f-]{36})\/groups(?:\/|$)/i;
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
    const person = u => ({ ...u.profile, namn: normalisera(`${u.firstName || ''} ${u.lastName || ''}`) });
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
      // Klasskoden behövs bara för att skilja på namnar: klara oss utan den om API:et säger nej
      .catch(e => { if (/type/.test(e.message)) return hamtaAnmalningar(sida, 'name'); throw e; })
      .then(rader => { post.rader = rader; post.fel = 0; })
      .catch(e => {
        // Försök igen av oss själva, först snabbt och sedan allt glesare
        post.fel = (post.fel || 0) + 1;
        const vanta = Math.min(1000 * 2 ** (post.fel - 1), 60000);
        post.vantaTill = Date.now() + vanta;
        if (post.fel <= 8) setTimeout(planera, vanta + 50);
        console.warn(`[Rating for Tjing] Hämtningen misslyckades, försök ${post.fel}.`, e.message);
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
    let el = rad.parentElement.parentElement;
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
    if (kvar.length === 0 && RESULTAT.test(location.pathname)) kvar = klassOvanfor(kandidater, rad);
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
    if (RESULTAT.test(location.pathname) && !kandidater.some(k => k.lag)) {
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

  function byggCeller(data, kolumner) {
    const holder = skapa('xk-celler', 'xk-celler');
    kolumner.forEach(k => {
      const cell = skapa('div', 'xk-cell' + (k.lagsnitt ? ' xk-snitt' : ''));
      cell.style.width = k.bredd + 'px';
      const tal = (data?.personer || []).map(k.tal);
      if (k.lagsnitt && tal.length) {
        // Stjärna när snittet inte bygger på hela laget
        const medel = snitt(data, k);
        const saknas = tal.includes(null);
        cell.append(skapa('span', 'xk-varde', medel == null ? '–' : k.visa(Math.round(medel)) + (saknas ? '*' : '')));
      } else {
        (data?.personer || []).forEach(p => {
          const rad = skapa('span', 'xk-varde');
          rad.append(p.okand ? '\u00a0' : varde(k, p));
          cell.append(rad);
        });
      }
      // Lag: visa vem som har vad när man håller musen över siffrorna
      if (data?.personer.length > 1) {
        cell.title = data.personer.filter(p => !p.okand).map(p => `${p.namn}: PDGA ${p.pdgaRating || '–'}, Tjing ${p.tjingRating || '–'}`).join('\n');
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
    document.querySelectorAll('[data-xk-titel]').forEach(el => { el.removeAttribute('title'); delete el.dataset.xkTitel; });
    // Låt återställningen slå igenom innan Tjings övergångar slås på igen, annars
    // mäter vi mitt i en animation och tror att synlig text är dold
    if (andrade.length) document.body.offsetWidth;
    andrade.forEach(([el, minne]) => { getComputedStyle(el).opacity; tillbaka(el, 'transition', minne.transition); });
  }

  function rensa() {
    document.querySelectorAll('.xk-celler, .xk-namnlista, .xk-lagnamn, .xk-under, .xk-rubriker, .xk-nav, .xk-etikett, .xk-grupp').forEach(e => e.remove());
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
      console.warn('[Rating for Tjing] Kolumnen syns inte. ' + [
        `Hämtade: ${post.rader.length}. Ritade: ${document.querySelectorAll('.xk-celler').length}. Fönster: ${innerWidth}.`,
        `RUBRIK: ${kod(el?.previousElementSibling)}`, `RAD: ${kod(el?.children[0])}`].join('\n'));
    }, 4000);
  }

  function rita() {
    // Raderna återställs och ritas om i samma steg. Utan det här tror webbläsaren att
    // innehållet ovanför har flyttats och skrollar sidan för att kompensera.
    const rot = document.documentElement;
    const x = scrollX, y = scrollY;
    const ankring = rot.style.getPropertyValue('overflow-anchor');
    rot.style.setProperty('overflow-anchor', 'none');
    try {
      ritaOm();
    } catch (e) {
      console.warn('[Rating for Tjing]', e);
      rensa();
    } finally {
      document.body.offsetHeight;
      if (scrollX !== x || scrollY !== y) scrollTo({ left: x, top: y, behavior: 'instant' });
      if (ankring) rot.style.setProperty('overflow-anchor', ankring);
      else rot.style.removeProperty('overflow-anchor');
      observator.takeRecords();   // våra egna ändringar ska inte väcka oss igen
    }
  }

  function ritaOm() {
    const grupper = location.pathname.match(GRUPPER);
    if (grupper) { ritaGrupper(grupper[1]); return; }
    document.querySelectorAll('.xk-grupp').forEach(e => e.remove());
    const resultat = location.pathname.match(RESULTAT);
    const m = resultat || location.pathname.match(SIDA);
    // Resultatsidans adress säger inte om det är en lagtävling, men menyn gör det
    const iMenyn = del => !!document.querySelector(`a[href*="/event/${m?.[1]}/${del}"]`);
    if (resultat && !iMenyn('teams') && !iMenyn('players')) { rensa(); return; }
    const lagsida = resultat ? iMenyn('teams') : m?.[2].toLowerCase() === 'teams';
    const valbara = lag => KOLUMNER.filter(k => val[k.id] && !k.namnlista && (!k.lagsnitt || lag));
    const valda = valbara(lagsida || !!resultat);
    const visaNamn = lagsida && val.spelarnamn;
    if (!m || (valda.length === 0 && !visaNamn)) { rensa(); return; }

    const sida = { eventId: m[1], lag: lagsida, status: resultat || m[3] === 'confirmed' ? 'ACCEPTED' : 'PENDING' };
    const post = farsk(sida);
    const alder = Date.now() - post.tid;
    if (!post.rader) return;

    const perNamn = new Map();
    post.rader.forEach(r => new Set([r.namn, ...r.alla.map(p => p.namn)]).forEach(namn => {
      if (namn) perNamn.set(namn, [...(perNamn.get(namn) || []), r]);
    }));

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
    if (resultat) { ritaResultat(sida, rader, valbara(lagsida || rader.some(r => r.linjer)), visaNamn); return; }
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
    // Lag med bara lagnamn: samma ordning som Tjings siffror, lägst först och de utan rating sist
    const falt = tabell.visar === 'pdga' ? 'pdgaRating' : 'tjingRating';
    rader.filter(r => !r.linjer).forEach(r => r.data?.personer.sort((a, b) => (a[falt] || Infinity) - (b[falt] || Infinity) || 0));
    if (saknade.length === 0) {
      egenSida = -1;
      sortering = null;
      rensa();
      if (visaNamn) ritaNamn(rader, tabell);
      return;
    }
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

  // En persons rating i grupperna: PDGA, annars Tjing, tvärtom eller båda
  function gruppRating(p, till) {
    const har = [p.pdgaRating && 'pdga', p.tjingRating && 'tjing'].filter(Boolean);
    const forst = val.grupper === 'tjing' ? har[har.length - 1] : har[0];
    const visas = val.grupper === 'bada' && har.length ? ['pdga', 'tjing'] : [forst || 'pdga'];
    visas.map(r => KOLUMNER.find(k => k.rating === r)).forEach(k => {
      const del = skapa('span', 'xk-del');
      // Saknas rating helt räcker ett streck
      if (har.length) del.append(ikon(...R_IKON[k.rating]));
      const tal = skapa('span', 'xk-tal');
      tal.append(varde(k, p));
      del.append(tal);
      till.append(del);
    });
    till.title = `PDGA ${p.pdgaRating || '–'}, Tjing ${p.tjingRating || '–'}`;
  }

  // Byter bara ut elementet om något har ändrats
  function laggIKort(kort, nytt, nummer) {
    nytt.dataset.nr = nummer;
    const el = kort.querySelector(`:scope > .xk-grupp[data-nr="${nummer}"]`);
    if (getComputedStyle(kort).position === 'static') satt(kort, 'position', 'relative');
    const utanStil = e => e.innerHTML.replace(/ style="[^"]*"/g, '');
    if (el && el.className === nytt.className && utanStil(el) === utanStil(nytt) && el.title === nytt.title) return el;
    el?.remove();
    kort.append(nytt);
    return nytt;
  }

  // Under klassen, i höjd med namnets rad
  function placeraUnderKlass(el, kort, klass, rad) {
    const ruta = kort.getBoundingClientRect(), k = klass.getBoundingClientRect();
    el.style.right = Math.round(ruta.right - k.right) + 'px';
    el.style.top = Math.round(rad.top - ruta.top) + 'px';
    el.style.height = Math.round(rad.bottom - rad.top) + 'px';
  }

  const lagMedel = personer => Object.fromEntries(KOLUMNER.filter(k => k.rating).map(k => {
    const medel = snitt({ personer }, k);
    return [k.id, medel == null ? null : Math.round(medel)];
  }));

  function gruppSnitt(personer, till) {
    const medel = lagMedel(personer);
    gruppRating(medel, till);
    // Stjärna om någon saknar rating. Den hänger utanför, så att siffrorna ändå står rakt.
    till.querySelectorAll('.xk-del').forEach(del => {
      const falt = del.querySelector('.xk-romb') ? 'pdgaRating' : 'tjingRating';
      if (medel[falt] != null && personer.some(p => !p[falt])) del.querySelector('.xk-tal').append(skapa('span', 'xk-stjarna', '*'));
    });
    till.title = `${oversatt('Snitt')}\n` + personer.map(p => `${p.namn || '–'}: PDGA ${p.pdgaRating || '–'}, Tjing ${p.tjingRating || '–'}`).join('\n');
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
    const lag = val.spelarnamn && rader.find(r => r.lag && r.namn && namn.every(n => r.alla.some(p => p.namn === n)));
    // Lagnamn som bara räknar upp spelarnas hela namn säger inget nytt
    const lagnamn = lag && !namn.every(n => lag.namn.includes(n)) ? lag.namn : '';
    if (!lagnamn && !val.gruppsnitt) return null;
    const nytt = skapa('xk-grupp', 'xk-grupp xk-lagrubrik');
    const text = skapa('span', 'xk-lagspelare', lagnamn || oversatt('Snitt'));
    if (lagnamn) text.title = lagnamn;
    nytt.append(text);
    if (val.gruppsnitt) nytt.append(snittdel(personer.map((p, i) => ({ ...p, namn: namn[i] }))));
    satt(kort, 'box-sizing', 'border-box');
    satt(kort, 'padding-top', parseFloat(getComputedStyle(kort).paddingTop) + 24 + 'px');
    satt(kort, 'height', 'auto');
    vaxRam(kort);
    const el = laggIKort(kort, nytt, 'lag');
    kopieraText(medlemmar[0].efternamn, el);
    return { el, placera: () => {
      const ruta = kort.getBoundingClientRect(), bild = medlemmar[0].ruta.previousElementSibling.getBoundingClientRect();
      el.style.left = Math.round(bild.left - ruta.left) + 'px';
      el.style.right = Math.round(ruta.right - medlemmar[0].klass.getBoundingClientRect().right) + 'px';
      el.style.top = Math.round(Math.min(bild.top, medlemmar[0].ruta.getBoundingClientRect().top) - 25 - ruta.top) + 'px';
    } };
  }

  function snittdel(personer) {
    const tal = skapa('span', 'xk-lagtal');
    gruppSnitt(personer, tal);
    return tal;
  }

  // Lagets snitt direkt efter lagnamnet, när det är Tjing som har skrivit namnet
  function snittEfterNamn({ namn, lag, kort, klass }) {
    const nytt = skapa('xk-grupp', 'xk-grupp xk-lagrubrik');
    nytt.append(snittdel(lag.personer));
    const el = laggIKort(kort, nytt, 'lag');
    kopieraText(namn, el);
    const sistaRaden = () => {
      const r = document.createRange();
      r.selectNodeContents(namn);
      return [...r.getClientRects()].filter(q => q.width).pop();
    };
    const k = klass.getBoundingClientRect(), bredd = el.offsetWidth + 6;
    let rad = sistaRaden();
    const slut = rad.top >= k.bottom ? k.right : k.left - 10;
    if (rad.right + 10 + bredd > slut) {
      satt(namn, 'max-width', Math.max(40, Math.floor(slut - bredd - 10 - namn.getBoundingClientRect().left)) + 'px');
      satt(namn, 'overflow', 'hidden');
      satt(namn, 'text-overflow', 'ellipsis');
      satt(namn, 'white-space', 'nowrap');
      if (!namn.title) { namn.title = normalisera(namn.textContent); namn.dataset.xkTitel = ''; }
      const hel = namn.getBoundingClientRect();
      rad = { top: hel.top, bottom: hel.bottom, right: hel.right };
    }
    const ruta = kort.getBoundingClientRect();
    el.style.left = Math.round(rad.right + 10 - ruta.left) + 'px';
    el.style.top = Math.round((rad.top + rad.bottom) / 2 - 10.5 - ruta.top) + 'px';
    return el;
  }

  function ritaGrupplag(l, nummer) {
    const { namn, lag, kort, klass } = l;
    if (!val.spelarnamn) {
      // Bara lagets snitt
      const nytt = skapa('xk-grupp', 'xk-grupp');
      gruppSnitt(lag.personer, nytt);
      const el = laggIKort(kort, nytt, nummer);
      kopieraText(namn, el);
      const k = klass.getBoundingClientRect();
      placeraUnderKlass(el, kort, klass, { top: k.bottom + 4, bottom: k.bottom + 24 });
      return [el];
    }
    const nytt = skapa('xk-grupp', 'xk-grupp xk-laget');
    lag.personer.forEach(p => {
      const rad = skapa('div', 'xk-lagrad'), tal = skapa('span', 'xk-lagtal');
      const spelare = skapa('span', 'xk-lagspelare', p.namn || '–');
      spelare.title = p.namn;
      gruppRating(p, tal);
      rad.append(spelare, tal);
      nytt.append(rad);
    });
    const snittet = val.gruppsnitt && snittEfterNamn(l);
    const el = laggIKort(kort, nytt, nummer);
    kopieraText(namn, el);
    const fore = kort.getBoundingClientRect(), stil = getComputedStyle(kort);
    const under = Math.max(textRuta(namn).bottom, klass.getBoundingClientRect().bottom) - fore.top + 5;
    satt(kort, 'box-sizing', 'border-box');
    satt(kort, 'height', 'auto');
    satt(kort, 'min-height', Math.ceil(under + nytt.children.length * GRUPPRAD + Math.max(8, parseFloat(stil.paddingBottom))) + 'px');
    vaxRam(kort);
    const ruta = kort.getBoundingClientRect(), text = textRuta(namn);
    el.style.left = Math.round(text.left - ruta.left) + 'px';
    el.style.right = Math.round(ruta.right - klass.getBoundingClientRect().right) + 'px';
    el.style.top = Math.round(Math.max(text.bottom, klass.getBoundingClientRect().bottom) - ruta.top + 5) + 'px';
    return snittet ? [el, snittet] : [el];
  }
  const GRUPPRAD = 21;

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
    if (val.grupper === 'ingen' || (!lag && !document.querySelector(`a[href*="/event/${eventId}/players"]`))) { rensa(); return; }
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
    const bredd = mall && talbredd(mall, [...lagen.flat(), ...lagen.map(lagMedel)]);
    const kvar = new Set();
    const extra = [...kort].map(([k, nr]) => lagradOver(k, nr.map(i => spelare[i]), nr.map(i => personer[i]), post.rader)).filter(Boolean);
    extra.forEach(({ el }) => kvar.add(el));
    spelare.map((s, i) => {
      const nytt = skapa('xk-grupp', 'xk-grupp');
      gruppRating(personer[i], nytt);
      // Läggs i kortet: Tjing klipper bort det som sticker ut utanför namnet
      const el = laggIKort(s.kort, nytt, spelare.filter(a => a.kort === s.kort).indexOf(s));
      kvar.add(el);
      el.style.setProperty('--xk-tal', bredd);
      kopieraText(s.efternamn, el);
      // Ett efternamn som inte får plats kortas till en rad
      const plats = s.klass.getBoundingClientRect().right - el.offsetWidth - 8 - s.efternamn.getBoundingClientRect().left;
      const text = synligText(s.efternamn), stil = getComputedStyle(s.efternamn);
      duk.font = `${stil.fontStyle} ${stil.fontWeight} ${stil.fontSize} ${stil.fontFamily}`;
      if (duk.measureText(text).width > plats) {
        satt(s.efternamn, 'max-width', Math.max(40, Math.floor(plats)) + 'px');
        satt(s.efternamn, 'overflow', 'hidden');
        satt(s.efternamn, 'text-overflow', 'ellipsis');
        satt(s.efternamn, 'white-space', 'nowrap');
        if (!s.efternamn.title) { s.efternamn.title = text; s.efternamn.dataset.xkTitel = ''; }
      }
      return el;
    }).forEach((el, i) => {
      const s = spelare[i];
      placeraUnderKlass(el, s.kort, s.klass, s.efternamn.getBoundingClientRect());
    });
    extra.forEach(x => x.placera());
    lagkort.forEach(l => {
      ritaGrupplag(l, 0).forEach(el => {
        el.style.setProperty('--xk-tal', bredd);
        kvar.add(el);
      });
    });
    document.querySelectorAll('.xk-grupp').forEach(el => { if (!kvar.has(el)) el.remove(); });
    const alla = [...spelare, ...lagkort].map(x => x.kort);
    let yta = alla[0];
    while (yta && !alla.every(k => yta.contains(k))) yta = yta.parentElement;
    tabellYta = yta || null;
  }

  function ritaResultat(sida, rader, valda, visaNamn) {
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

    const kolumner = valda.filter(k => !k.rating || k.rating !== visar)
      .map(k => ({ ...k, bredd: rubrikBredd(k, grupper[0].huvud, true) - 8 }));
    if (sortering && (sortering.eventId !== sida.eventId || !kolumner.some(k => k.id === sortering.id))) sortering = null;
    aktuelltEvent = sida.eventId;
    const bort = (g, vilka) => g.lista.parentElement.querySelectorAll(vilka).forEach(e => e.remove());

    grupper.forEach(g => {
      if (visaNamn) ritaNamn(g.rader, g.t);
      else bort(g, '.xk-namnlista, .xk-lagnamn');
    });

    // Samma lägen i alla tabeller, så att kolumnerna står i linje nedåt sidan
    const bredd = kolumner.reduce((summa, k) => summa + k.bredd, 0);
    const matt = grupper.map(luckan);
    const vanster = Math.max(...matt.map(l => l.vanster)), hoger = Math.min(...matt.map(l => l.hoger));
    if (kolumner.length && hoger - vanster >= bredd + 3 * LUFT) {
      const start = Math.round(medRating ? vanster + LUFT : Math.max(vanster + LUFT, hoger - 3 * LUFT - bredd));
      const k = sortering && kolumner.find(x => x.id === sortering.id);
      grupper.forEach(g => {
        bort(g, '.xk-under');
        lyssnaPaRubriker(g.huvud);
        if (k) sortera(g.rader, g.t, k);
        g.rader.forEach(({ rad, p, data, linjer }) => sattCeller(rad, data, kolumner, false, start, p || g.rader[0].p, linjer));
        ritaRubriker(g.t, kolumner, start, 1, bredd);
      });
      return;
    }

    if (kolumner.length === 0) { grupper.forEach(g => bort(g, '.xk-under, .xk-celler, .xk-rubriker')); return; }
    aterstall();
    grupper.forEach(g => {
      bort(g, '.xk-namnlista, .xk-lagnamn, .xk-celler, .xk-rubriker');
    });
    // Ratingen bredvid namnen, men bara om den ryms på alla rader. Annars under dem.
    const flera = grupper.flatMap(g => g.rader).filter(r => r.linjer && !r.namnlista && r.data);
    const plats = flera.length ? talbredd(flera[0].linjer[0], flera.flatMap(r => r.data.personer)) : '';
    const bredvid = flera.length > 0 && flera.every(r => ritaBredvid(r, kolumner.filter(k => !k.lagsnitt), plats));
    if (!bredvid) grupper.forEach(g => bort(g, '.xk-bredvid'));
    grupper.forEach(g => {
      g.rader.forEach(r => {
        if (r.namnlista) r.linjer = r.namnlista = null;   // namnen skrivs i stället på raden under
        ritaUnder(r, kolumner, visaNamn, bredvid && flera.includes(r));
      });
    });
  }

  // Lediga utrymmet mellan namnet (eller Tjings rating) och nästa kolumn
  function luckan(g) {
    const kant = el => {
      const b = textRuta(el);
      return { left: Math.min(b.left, ...[...el.querySelectorAll('svg, img')].map(x => x.getBoundingClientRect()).filter(x => x.width > 0).map(x => x.left)), right: b.right };
    };
    const ankare = Math.max(0, g.rating), nasta = g.rubriker[ankare + 1];
    const cellVid = (rad, x) => egna(rad).map(textRuta).filter(b => b && Math.abs(b.right - x) < 24);
    let vanster = kant(g.rubriker[ankare]).right, hoger = nasta ? kant(nasta).left : g.huvud.getBoundingClientRect().right;
    g.rader.forEach(r => {
      if (g.rating < 1) {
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
    if (getComputedStyle(r.rad).position === 'static') r.rad.style.position = 'relative';
    const nytt = skapa('xk-under', 'xk-under xk-bredvid');
    r.data.personer.forEach(p => {
      const linje = skapa('div', 'xk-linje');
      if (!p.okand) kolumner.forEach(k => {
        const del = skapa('span', 'xk-del'), tal = skapa('span', 'xk-tal');
        if (k.rating) del.append(ikon(...R_IKON[k.rating]));
        else del.append(oversatt(k.rubrik) + ' ');
        tal.append(varde(k, p));
        del.append(tal);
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

  function ritaUnder(r, kolumner, visaNamn, bredvid) {
    let el = r.rad.querySelector(':scope > .xk-under:not(.xk-bredvid)');
    const personer = r.data?.personer || [];
    if (personer.length === 0) { el?.remove(); return; }

    const perSpelare = kolumner.filter(k => !k.lagsnitt), snittKol = kolumner.filter(k => k.lagsnitt);
    const nytt = skapa('xk-under', 'xk-under');
    const rad = (namn, varden) => {
      const linje = skapa('div', 'xk-linje');
      if (namn) linje.append(skapa('span', 'xk-spelare', namn));
      varden.forEach(([k, v]) => {
        const del = skapa('span', 'xk-del');
        if (k.rating) del.append(ikon(...R_IKON[k.rating]));
        del.append((k.rating ? rNamn(k) : oversatt(k.rubrik)) + ' ');
        const tal = skapa('span', 'xk-tal');
        tal.append(...[v].flat());
        del.append(tal);
        linje.append(del);
      });
      nytt.append(linje);
    };
    if (visaNamn && r.linjer && !r.lagSyns && r.data.namn) rad(r.data.namn, []);
    if (bredvid) { /* redan på spelarens rad */ }
    else if (r.data.lag && visaNamn && !r.linjer) personer.forEach(p => rad(p.namn || '–', perSpelare.map(k => [k, varde(k, p)])));
    else if (perSpelare.length) rad('', perSpelare.map(k => [k, personer.flatMap((p, i) => (i ? [' / ', varde(k, p)] : [varde(k, p)]))]));
    if (snittKol.length) {
      rad('', snittKol.map(k => {
        const medel = snitt(r.data, k);
        return [k, medel == null ? '–' : Math.round(medel) + (personer.some(p => k.tal(p) == null) ? '*' : '')];
      }));
    }

    if (nytt.children.length === 0) { el?.remove(); return; }
    if (!el || el.innerHTML !== nytt.innerHTML) {
      el?.remove();
      el = nytt;
      r.rad.insertBefore(el, egna(r.rad).pop());
    }
    if (getComputedStyle(r.rad).position === 'static') r.rad.style.position = 'relative';
    const ruta = r.rad.getBoundingClientRect(), stil = getComputedStyle(r.rad), namn = textRuta(r.linjer ? r.linjer[r.linjer.length - 1] : r.p);
    const extra = el.children.length * UNDERRAD;
    satt(r.rad, 'box-sizing', 'border-box');
    satt(r.rad, 'padding-bottom', parseFloat(stil.paddingBottom) + extra + 'px');
    satt(r.rad, 'min-height', ruta.height + extra + 'px');
    kopieraText(r.p, el);
    el.style.left = Math.round(namn.left - ruta.left) + 'px';
    el.style.top = Math.round(Math.min(ruta.height - 6, namn.bottom - ruta.top + 5)) + 'px';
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
      if (t.resultat) return;   // placeringen i tävlingen ska stå kvar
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
    // På resultatsidan tar ett tredje klick tillbaka ställningen
    if (sortering?.id === id && !sortering.fallande && RESULTAT.test(location.pathname)) { sortering = null; rita(); return; }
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
    const text = k.rating ? rNamn(k) : oversatt(k.rubrik);
    const synliga = egnaRubriker(huvud).filter(textRuta);
    const s = getComputedStyle(textElement(forsta ? synliga[0] : synliga.pop()));
    duk.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    const sparr = (parseFloat(s.letterSpacing) || 0) * text.length;
    return Math.ceil(duk.measureText(text).width + sparr) + (k.rating ? 19 : 0) + 8 + 12 + 16;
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
  const rNamn = k => (k.rating === 'pdga' ? 'PDGA' : 'Tjing');

  function rubrikKnapp(k, klass, text) {
    // div i stället för button, så att Tjings knappstil inte slår igenom
    const b = skapa('div', klass + ' xk-sort', k.rating ? null : text);
    if (k.rating) {
      const etikett = skapa('span', 'xk-rtext');
      etikett.append(ikon(...R_IKON[k.rating]), rNamn(k));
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
      knapp('M10 3 5 8l5 5', oversatt('Föregående kolumn'), egenSida >= 0 || tjingBakat, () => {
        if (egenSida >= 0) ga(-1);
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
    const rubriker = egnaRubriker(t.huvud).filter(textRuta);

    // Tjings kolumner från namnet till och med den som våra ska stå efter
    const kol = [];
    for (let i = t.namn; i <= t.ankare; i++) {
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
    const start = Math.round(Math.min(kant, kol[kol.length - 1].hoger + LUFT));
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
      if (r.linjer && !r.namnlista) { ritaLagnamn(r, t); return; }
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

      const lagrad = textRuta(cell);
      const hojd = Math.max(22, lagrad.bottom - lagrad.top);
      const allt = hojd + namn.length * NAMNRAD;
      if (r.rad.clientHeight < allt + 16) satt(r.rad, 'min-height', allt + 16 + 'px');
      const ruta = r.rad.getBoundingClientRect(), nu = textRuta(cell);
      const topp = ruta.top + (ruta.height - allt) / 2;
      satt(cell, 'transform', `translateY(${(topp + hojd / 2 - (nu.top + nu.bottom) / 2).toFixed(1)}px)`);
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
        const r = rubrikKnapp(k, 'xk-rubrik', oversatt(k.rubrik));
        r.style.width = k.bredd + 'px';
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

  chrome.storage.sync.get(STANDARDVAL, sparat => { val = sparat; valjSprak(val.sprak); planera(); });
  chrome.storage.onChanged.addListener(andringar => {
    for (const [id, a] of Object.entries(andringar)) if (id in STANDARDVAL) val[id] = a.newValue ?? STANDARDVAL[id];
    if (andringar.sprak) { valjSprak(val.sprak); rensa(); }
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

  // Skyddsnät: har inget ritats på en sida där vi borde synas, titta efter igen några gånger
  let vaktad = '', forsok = 0;
  setInterval(() => {
    if (document.hidden) return;
    if (location.pathname !== vaktad) { vaktad = location.pathname; forsok = 0; }
    if (forsok >= 20 || ![SIDA, RESULTAT, GRUPPER].some(s => s.test(vaktad))) return;
    if (document.querySelector('.xk-celler, .xk-under, .xk-nav, .xk-namnlista, .xk-lagnamn, .xk-grupp')) return;
    forsok++;
    planera();
  }, 1500);
})();
