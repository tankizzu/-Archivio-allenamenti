/* Archivio Allenamenti — logica della pagina */
(function () {
  'use strict';

  /* ---------- ponte con Android (o finto, per provarla nel browser) ---------- */
  var A = window.Android;
  var mem = {}; // solo browser: file scelti
  var N = A ? {
    load: function () { return A.loadData(); },
    save: function (s) { return A.saveData(s); },
    pickFiles: function () { A.pickFiles(); },
    pickBackup: function () { A.pickBackup(); },
    saveFile: function (n, m, c) { A.saveFile(n, m, c); },
    b64: function (s) { return A.readBase64(s); },
    url: function (s) { return A.fileUrl(s); },
    del: function (s) { return A.deleteAttachment(s); },
    open: function (s) { A.openAttachment(s); },
    share: function (t) { A.shareText(t); },
    version: function () { return A.appVersion(); },
    code: function () { return A.versionCode ? A.versionCode() : 0; },
    canOcr: function () { try { return !!(A.canOcr && A.canOcr()); } catch (e) { return false; } },
    ocr: function (s, id) { A.ocr(s, id); },
    fetch: function (u, id) { A.fetchAsync(u, id); },
    post: function (u, body, id) { if (A.postAsync) A.postAsync(u, body, id); else window.onFetch(id, false, ''); },
    fetchImage: function (u, id) { if (A.fetchImageAsync) A.fetchImageAsync(u, id); else window.onImage(id, ''); },
    openUrl: function (u) { A.openUrl(u); },
    tick: function () { try { A.tick(); } catch (e) {} },
    saveImg: function (b64) { try { return A.writeImage(b64); } catch (e) { return ''; } },
    copy: function (t) { try { A.copyText(t); } catch (e) {} },
    shareClaude: function (list, t) { try { A.shareToClaude(JSON.stringify(list), t); } catch (e) { N.copy(t); N.openClaude(); } },
    openClaude: function () { try { A.openClaude(); } catch (e) {} },
    bars: function (c, dark) { try { A.setBars(c, dark); } catch (e) {} }
  } : {
    load: function () { try { return localStorage.getItem('archivio') || ''; } catch (e) { return ''; } },
    save: function (s) { try { localStorage.setItem('archivio', s); return true; } catch (e) { return false; } },
    pickFiles: function () { browserPick('application/pdf,image/*', true, function (files) {
      var out = [], left = files.length;
      if (!left) return window.onFilesPicked([]);
      files.forEach(function (f, i) {
        var r = new FileReader();
        r.onload = function () {
          var stored = Date.now() + '_' + i + '_' + f.name;
          mem[stored] = { b64: String(r.result).split(',')[1], url: URL.createObjectURL(f) };
          out[i] = { name: f.name, stored: stored, mime: f.type, size: f.size };
          if (--left === 0) window.onFilesPicked(out);
        };
        r.readAsDataURL(f);
      });
    }); },
    pickBackup: function () { browserPick('.json,application/json', false, function (files) {
      if (!files[0]) return; files[0].text().then(function (t) { window.onBackupPicked(t); });
    }); },
    saveFile: function (n, m, c) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([c], { type: m })); a.download = n; a.click();
      setTimeout(function () { window.onFileSaved(true); }, 100);
    },
    b64: function (s) { return mem[s] ? mem[s].b64 : ''; },
    url: function (s) { return mem[s] ? mem[s].url : ''; },
    del: function (s) { delete mem[s]; return true; },
    open: function (s) { if (mem[s]) window.open(mem[s].url); else toast('File non disponibile in questa anteprima'); },
    share: function (t) { if (navigator.clipboard) navigator.clipboard.writeText(t); toast('Testo copiato'); },
    version: function () { return 'anteprima'; },
    code: function () { return 0; },
    canOcr: function () { return false; },
    ocr: function (s, id) { window.onOcr(id, false, ''); },
    fetch: function (u, id) { fetch(u).then(function (r) { return r.ok ? r.text() : Promise.reject(); }).then(function (t) { window.onFetch(id, true, t); }, function () { window.onFetch(id, false, ''); }); },
    post: function (u, body, id) { fetch(u, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body }).then(function (r) { return r.ok ? r.text() : Promise.reject(); }).then(function (t) { window.onFetch(id, true, t); }, function () { window.onFetch(id, false, ''); }); },
    fetchImage: function (u, id) {
      fetch(u).then(function (r) { return r.ok && /^image\//.test(r.headers.get('content-type') || '') ? r.blob() : Promise.reject(); }).then(function (b) {
        var fr = new FileReader(); fr.onload = function () { var b64 = String(fr.result).split(',')[1], k = Date.now() + '_b' + Math.random().toString(36).slice(2, 7) + '.jpg'; mem[k] = { b64: b64, url: fr.result }; window.onImage(id, k); }; fr.readAsDataURL(b);
      }, function () { window.onImage(id, ''); });
    },
    openUrl: function (u) { window.open(u); },
    tick: function () {},
    copy: function (t) { try { navigator.clipboard.writeText(t); } catch (e) {} },
    shareClaude: function (list, t) { try { navigator.clipboard.writeText(t); } catch (e) {} toast('Anteprima: ' + list.length + ' file da mandare a Claude'); },
    openClaude: function () { window.open('https://claude.ai/new'); },
    saveImg: function (b64) { var k = Date.now() + '_d' + Math.random().toString(36).slice(2, 7) + '.jpg'; mem[k] = { b64: b64, url: 'data:image/jpeg;base64,' + b64 }; return k; },
    bars: function () {}
  };
  var waits = {};
  function waitFor(id) { return new Promise(function (res) { waits[id] = res; }); }
  window.onOcr = window.onFetch = function (id, ok, text) { var r = waits[id]; delete waits[id]; if (r) r(ok ? text : null); };
  window.onImage = function (id, stored) { var r = waits[id]; delete waits[id]; if (r) r(stored || null); };
  function ocrText(stored) { var id = 'o' + Math.random().toString(36).slice(2); var p = waitFor(id); N.ocr(stored, id); return p; }
  function getText(url) { var id = 'f' + Math.random().toString(36).slice(2); var p = waitFor(id); N.fetch(url, id); return p; }
  function browserPick(accept, multiple, cb) {
    var i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple;
    i.onchange = function () { cb(Array.prototype.slice.call(i.files)); }; i.click();
  }

  /* ---------- dati ---------- */
  var db = { versione: 1, allenamenti: [] };
  try { var raw = N.load(); if (raw) db = JSON.parse(raw); } catch (e) { db = { versione: 1, allenamenti: [] }; }
  if (!db.allenamenti) db.allenamenti = [];
  if (!db.rosa) db.rosa = [];
  if (!db.partite) db.partite = [];

  function persist() {
    db.aggiornato = new Date().toISOString();
    if (!N.save(JSON.stringify(db))) toast('Non sono riuscito a salvare');
  }
  function uid() { return 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function byId(id) { for (var i = 0; i < db.allenamenti.length; i++) if (db.allenamenti[i].id === id) return db.allenamenti[i]; return null; }
  function sorted() { return db.allenamenti.slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ---------- utilità ---------- */
  var MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  var GG = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
  var GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  function d(date) { var p = (date || '').split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function fmtLong(date) { if (!date) return 'senza data'; var x = d(date); return GIORNI[x.getDay()] + ' ' + x.getDate() + ' ' + MESI[x.getMonth()] + ' ' + x.getFullYear(); }
  function fmtShort(date) { if (!date) return '—'; var x = d(date); return x.getDate() + ' ' + MESI[x.getMonth()].slice(0, 3); }
  function monthKey(date) { return (date || '').slice(0, 7); }
  function monthLabel(k) { if (!k) return 'Senza data'; var p = k.split('-'); return MESI[+p[1] - 1] + ' ' + p[0]; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function today() { var x = new Date(); return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }
  function durata(t) { return t.durata || Parser.minutesBetween(t.inizio, t.fine); }
  function fmtMin(m) { if (!m) return ''; var h = Math.floor(m / 60), r = m % 60; return h ? h + 'h' + (r ? ' ' + r + "'" : '') : r + "'"; }
  function isPdf(f) { return /pdf$/i.test(f.mime || '') || /\.pdf$/i.test(f.name || ''); }
  function isFuture(t) { return !!t.date && t.date > today(); }
  function done() { return db.allenamenti.filter(function (t) { return !isFuture(t); }); }
  function addDays(date, n) { var x = d(date); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }
  function gameOn(date) { return db.partite.filter(function (g) { return g.data === date; })[0] || null; }
  /** Prossimo giorno di allenamento (lun/mer/ven) da oggi in poi senza scheda e senza partita. */
  function nextTrainingDate() {
    var dt = today();
    for (var i = 0; i < 21; i++) {
      var c = addDays(dt, i);
      if (Parser.weekdayDefaults(c) && !gameOn(c) && !db.allenamenti.some(function (t) { return t.date === c; })) return c;
    }
    return dt;
  }
  function nextGame() { var t = today(); return db.partite.filter(function (g) { return g.data >= t; }).sort(function (a, b) { return a.data < b.data ? -1 : 1; })[0] || null; }
  function gameLabel(g) { return (g.casa ? 'in casa' : 'in trasferta') + ' vs ' + g.avversario; }
  function activePlayers() { return db.rosa.filter(function (p) { return !p.uscito; }).sort(function (a, b) { return (a.numero || 999) - (b.numero || 999) || a.nome.localeCompare(b.nome, 'it'); }); }
  function playerName(p) { return (p.numero ? '#' + p.numero + ' ' : '') + p.nome; }
  /** Chiave dell'esercizio, tenendo conto degli esercizi che hai unito a mano. */
  function exKey(title) {
    var k = Parser.exerciseKey(title), al = db.esAlias || {}, n = 0;
    while (al[k] && n++ < 10) k = al[k];
    return k;
  }
  function isExercise(title) {
    var raw = String(title || '').toLowerCase().replace(/\(.*?\)/g, '').trim();
    return !!raw && !NON_ESERCIZI[raw];
  }
  var NON_ESERCIZI = { 'partita': 1, 'attivazione': 1, 'fine allenamento': 1, 'riscaldamento': 1, 'defaticamento': 1 };
  /** Tutti gli esercizi delle scalette, raggruppati per nome. */
  function exercises() {
    var map = {};
    done().concat(db.allenamenti.filter(isFuture)).forEach(function (t) {
      (t.blocchi || []).forEach(function (b) {
        if (!isExercise(b.titolo)) return;
        var k = exKey(b.titolo); if (!k) return;
        if (!map[k]) map[k] = { key: k, name: b.titolo, uses: [], last: '', nomi: {} };
        var e = map[k];
        var nm = (b.titolo || '').trim();
        e.nomi[nm] = (e.nomi[nm] || 0) + 1;
        var same = e.uses.filter(function (u) { return u.id === t.id; })[0];
        if (same) {
          // stesso esercizio ripetuto nello stesso allenamento (es. con una variante): conta una volta
          same.b = { titolo: same.b.titolo, minuti: (same.b.minuti || 0) + (b.minuti || 0), descrizione: same.b.descrizione || b.descrizione, varianti: (same.b.varianti || []).concat(b.varianti || []), disegni: (same.b.disegni || []).concat(b.disegni || []) };
        } else e.uses.push({ id: t.id, date: t.date, b: b });
        (b.disegni || []).forEach(function (dg) { if (dg && dg.g) (e.disegni = e.disegni || []).push(dg); });
        if (!isFuture(t) && t.date > e.last) e.last = t.date;
        if (b.descrizione && (!e.desc || b.descrizione.length > e.desc.length)) e.desc = b.descrizione;
      });
    });
    var nomi = db.esNomi || {};
    return Object.keys(map).map(function (k) {
      var e = map[k];
      // nome mostrato: quello scelto da te, altrimenti il più usato
      e.name = nomi[k] || Object.keys(e.nomi).sort(function (a, b) { return e.nomi[b] - e.nomi[a] || a.length - b.length; })[0];
      return e;
    });
  }
  /* ---------- argomenti degli esercizi ---------- */
  var CATEGORIE = [
    { id: 'attivazione', n: 'Attivazione', re: /attivaz|riscald|skip|burpee|mobilit/ },
    { id: 'palleggio', n: 'Palleggio', re: /palleg|ball ?handling|cambi[oi]? (di )?mano|dribbl|crossover/ },
    { id: 'passaggio', n: 'Passaggio', re: /passag|tic.?tac|baseball|treccia|scarico/ },
    { id: 'tiro', n: 'Tiro', re: /\btir[oi]\b|tirare|canestr|terzo tempo|3° tempo|arresto|appoggio/ },
    { id: 'difesa', n: 'Difesa', re: /difes|close.?out|scivol|tagliafuori|taglia fuori|rimbalz|pressing|anticip|raddopp/ },
    { id: 'situazioni', n: 'Situazioni 1vs1 e collaborazioni', re: /\d ?vs ?\d|\dc\d|contro|situazion|smarc|taglio|dai e vai|back ?door|pick|blocco|lettura|pericolo|collaboraz/ },
    { id: 'transizione', n: 'Transizione', re: /transiz|contropiede|fast ?break|ripartenz/ },
    { id: 'fisico', n: 'Corsa e fisico', re: /\bcorr|scatt|velocit|resisten|rapidit|coordinaz|recuperare/ },
    { id: 'gioco', n: 'Partita e gioco', re: /partita|gioco libero|flash|minuti di gioco/ }
  ];
  var CAT_ALTRO = { id: 'altro', n: 'Altro' };
  function catById(id) { return CATEGORIE.filter(function (c) { return c.id === id; })[0] || CAT_ALTRO; }
  function autoCat(e) {
    var names = Object.keys(e.nomi || {}).concat([e.name]).join(' ').toLowerCase();
    for (var i = 0; i < CATEGORIE.length; i++) if (CATEGORIE[i].re.test(names)) return CATEGORIE[i].id;
    var d = (e.desc || '').toLowerCase();
    for (i = 0; i < CATEGORIE.length; i++) if (CATEGORIE[i].re.test(d)) return CATEGORIE[i].id;
    return 'altro';
  }
  function exCat(e) { return (db.esCat || {})[e.key] || autoCat(e); }
  /** Esercizio preso dai PDF fatti al PC (Basket Archive): ha i disegni o viene da un PDF. */
  function fromBA(e) { return (e.disegni || []).some(function (dg) { return dg.f !== 'foto'; }) || e.uses.some(function (u) { var t = byId(u.id); return t && t.fonte === 'pdf'; }); }
  function usualMin(e) {
    var m = e.uses.map(function (u) { return u.b.minuti || 0; }).filter(Boolean).sort(function (a, b) { return a - b; });
    return m.length ? m[Math.floor(m.length / 2)] : null;
  }

  /** Coppie di esercizi con nomi simili, da unire o tenere separati. */
  function prepareDiagrams(all) {
    var list = []; all.forEach(function (e) { (e.disegni || []).forEach(function (d) { list.push(d); }); });
    Diagrams.prepare(list);
  }
  function duplicates(all) {
    prepareDiagrams(all);
    var no = {}; (db.esDistinti || []).forEach(function (x) { no[x] = 1; });
    var out = [];
    for (var i = 0; i < all.length; i++) for (var j = i + 1; j < all.length; j++) {
      var a = all[i], b = all[j], pair = [a.key, b.key].sort().join('|');
      if (no[pair]) continue;
      var sim = Parser.similarity(Parser.exerciseKey(a.name), Parser.exerciseKey(b.name));
      var draw = a.disegni && b.disegni ? Diagrams.best(a.disegni, b.disegni) : null;
      // proposti se il nome si somiglia, oppure se il disegno è molto simile anche con nomi diversi
      var comparable = !!draw;
      // nomi un po' simili ma disegni chiaramente diversi: non li propongo
      if (comparable && draw.s < 0.3 && sim < 0.8) continue;
      // senza i due disegni da guardare non si può decidere: la coppia non viene proposta
      if (!comparable) continue;
      if (sim >= 0.6 || draw.s >= 0.6) out.push({ a: a, b: b, sim: sim, draw: draw, pair: pair, score: Math.max(sim, draw ? draw.s : 0) + (draw ? draw.s * .2 : 0) });
    }
    return out.sort(function (x, y) { return y.score - x.score; });
  }
  function mergeExercises(fromKey, toKey, name) {
    if (fromKey === toKey) return;
    db.esAlias = db.esAlias || {};
    db.esAlias[fromKey] = toKey;
    Object.keys(db.esAlias).forEach(function (k) { if (db.esAlias[k] === fromKey) db.esAlias[k] = toKey; });
    if (name) { db.esNomi = db.esNomi || {}; db.esNomi[toKey] = name; }
    if (db.esNomi && db.esNomi[fromKey]) delete db.esNomi[fromKey];
    persist();
  }
  function stars(v, act) {
    var h = '<span class="stars" role="group" aria-label="Voto">';
    for (var i = 1; i <= 5; i++) h += act ? '<button class="star' + (i <= (v || 0) ? ' on' : '') + '" data-act="' + act + '" data-v="' + i + '" aria-label="' + i + ' su 5">★</button>'
      : '<span class="star' + (i <= (v || 0) ? ' on' : '') + '">★</span>';
    return h + '</span>';
  }
  function season(date) { var x = d(date); var y = x.getMonth() >= 7 ? x.getFullYear() : x.getFullYear() - 1; return y + '/' + String(y + 1).slice(2); }

  var toastT;
  function toast(msg) {
    var t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('show'); }, 2400);
  }
  function confirmSheet(title, text, okLabel, onOk) {
    var s = document.getElementById('sheet');
    s.innerHTML = '<div class="panel"><h3>' + esc(title) + '</h3><p>' + esc(text) + '</p><div class="row">' +
      '<button class="btn" data-s="no">Annulla</button><button class="btn accent" data-s="ok">' + esc(okLabel) + '</button></div></div>';
    s.hidden = false;
    s.onclick = function (e) {
      var b = e.target.closest('[data-s]');
      if (e.target === s || (b && b.dataset.s === 'no')) { s.hidden = true; }
      else if (b && b.dataset.s === 'ok') { s.hidden = true; onOk(); }
    };
  }

  /* ---------- PDF ---------- */
  function b64ToBytes(b64) { var bin = atob(b64), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  function openPdf(stored) {
    var b = N.b64(stored); if (!b) return Promise.reject(new Error('vuoto'));
    return pdfjsLib.getDocument({ data: b64ToBytes(b), isEvalSupported: false }).promise;
  }
  function pdfText(stored) {
    return openPdf(stored).then(function (doc) {
      var pages = [];
      for (var p = 1; p <= doc.numPages; p++) pages.push(doc.getPage(p).then(function (pg) { return pg.getTextContent(); }));
      return Promise.all(pages).then(function (contents) {
        var out = '';
        // carattere del titolo del documento = grassetto: serve per riconoscere i titoli degli esercizi
        var boldFont = null;
        contents.some(function (c) { return c.items.some(function (it) { if (it.str && it.str.trim()) { boldFont = it.fontName; return true; } return false; }); });
        var BOLD = '\u0002';
        contents.forEach(function (c) {
          var line = '', allBold = true, prevY = null;
          function flush() { if (line.trim()) out += (allBold && boldFont ? BOLD : '') + line + '\n'; line = ''; allBold = true; }
          c.items.forEach(function (it) {
            var y = it.transform ? it.transform[5] : null;
            if (prevY !== null && y !== null && Math.abs(y - prevY) > 2) flush();
            if (it.str) {
              if (line && !/\s$/.test(line) && !/^\s/.test(it.str)) line += ' ';
              line += it.str;
              if (it.str.trim() && it.fontName !== boldFont) allBold = false;
              prevY = y;
            }
            if (it.hasEOL) flush();
          });
          flush();
        });
        return out;
      });
    });
  }
  function pdfDiagramsFor(stored, nBlocks) {
    return openPdf(stored).then(function (doc) { return Diagrams.fromPdf(doc, nBlocks, N.saveImg); });
  }
  function trainingsToAnalyze() {
    return db.allenamenti.filter(function (t) {
      return t.disegniV !== 2 && (t.allegati || []).some(isPdf) && (t.blocchi || []).length && N.url((t.allegati.filter(isPdf)[0] || {}).stored);
    });
  }
  /** Ritaglia i disegni dai PDF già importati e li collega agli esercizi della scaletta. */
  function analyzeAll() {
    var list = trainingsToAnalyze(); if (!list.length) return;
    ui.analyzing = { done: 0, total: list.length }; render();
    var chain = Promise.resolve(), found = 0;
    list.forEach(function (t) {
      chain = chain.then(function () {
        // rifaccio da capo i disegni (versione nuova: con la lettura di giocatori e frecce)
        (t.blocchi || []).forEach(function (b) { (b.disegni || []).forEach(function (dg) { N.del(dg.s); }); delete b.disegni; });
        var pdfs = t.allegati.filter(isPdf);
        return pdfs.reduce(function (c, a) {
          return c.then(function () {
            return pdfText(a.stored).then(function (tx) {
              var parsed = Parser.parsePdfText(tx).blocchi;
              if (!parsed.length) return;
              return pdfDiagramsFor(a.stored, parsed.length).then(function (per) {
                per.forEach(function (list2, k) {
                  if (!list2.length) return;
                  // esercizio della scaletta con lo stesso nome; altrimenti stessa posizione
                  var key = Parser.exerciseKey(parsed[k].titolo), target = null;
                  t.blocchi.forEach(function (b) { if (!target && !(b.disegni || []).length && Parser.exerciseKey(b.titolo) === key) target = b; });
                  if (!target && t.blocchi.length === parsed.length && !(t.blocchi[k].disegni || []).length) target = t.blocchi[k];
                  if (target) { target.disegni = list2; found += list2.length; } else list2.forEach(function (dg) { N.del(dg.s); });
                });
              });
            }, function () {});
          });
        }, Promise.resolve()).then(function () { t.disegniFatti = true; t.disegniV = 2; ui.analyzing.done++; persist(); if (stack[stack.length - 1].name === 'esercizi') render(); });
      });
    });
    chain.then(function () { ui.analyzing = null; persist(); render(); toast(found ? found + ' disegni ritagliati e confrontati' : 'Nei PDF non ho trovato disegni'); });
  }
  function pdfThumb(stored, canvas) {
    openPdf(stored).then(function (doc) { return doc.getPage(1); }).then(function (pg) {
      var v = pg.getViewport({ scale: 1 }); var scale = 320 / v.width; var vp = pg.getViewport({ scale: scale });
      canvas.width = vp.width; canvas.height = vp.height;
      return pg.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    }).catch(function () {});
  }

  /* ---------- navigazione ---------- */
  var stack = [];
  var ui = { q: '', mese: '', tab: 'lista' };
  var view = document.getElementById('view');

  var scrolls = {};
  function go(name, params) { scrolls[stack.length] = window.scrollY; stack.push({ name: name, params: params || {} }); render('fwd'); window.scrollTo(0, 0); N.tick(); }
  function back() {
    if (stack.length > 1) { stack.pop(); render('back'); window.scrollTo(0, scrolls[stack.length - 1] || 0); return true; }
    return false;
  }
  var TABS = ['lista', 'esercizi', 'stat', 'altro'];
  function tab(name) {
    if (ui.tab === name && stack.length === 1) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    var dir = stack.length === 1 ? (TABS.indexOf(name) > TABS.indexOf(ui.tab) ? 'fwd' : 'back') : 'tab';
    ui.tab = name; stack = [{ name: name, params: {} }]; render(dir); window.scrollTo(0, 0); N.tick();
  }
  // dentro una fila che scorre in orizzontale (filtri, miniature) il dito scorre quella, non cambia scheda
  function inHScroll(el) {
    for (; el && el !== document.body; el = el.parentElement) {
      if (el.scrollWidth > el.clientWidth + 2) {
        var ox = getComputedStyle(el).overflowX;
        if (ox === 'auto' || ox === 'scroll') return true;
      }
    }
    return false;
  }
  // scorrimento col dito tra le schede (come in Calendari Basket)
  (function () {
    var sx = 0, sy = 0, st = 0, ok = false;
    document.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) { ok = false; return; }
      var t = e.target;
      ok = stack.length === 1 && !(t.closest && t.closest('input,select,textarea,#sheet,#viewer,.bars,.chips,.fchips,.bthumbs')) && !inHScroll(t);
      sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now();
    }, { passive: true });
    document.addEventListener('touchend', function (e) {
      if (!ok) return;
      var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6 && Date.now() - st < 600) {
        var i = TABS.indexOf(ui.tab) + (dx < 0 ? 1 : -1);
        if (i >= 0 && i < TABS.length) tab(TABS[i]);
      }
    }, { passive: true });
  })();
  /* coriandoli coi colori Bulldogs, per le 5 stelle */
  function confetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var cols = ['#2443c8', '#f2c500', '#ffffff'], c = document.createElement('canvas'), dpr = window.devicePixelRatio || 1;
    c.className = 'confetti'; c.width = innerWidth * dpr; c.height = innerHeight * dpr; document.body.appendChild(c);
    var x = c.getContext('2d'); x.scale(dpr, dpr);
    var P = [];
    for (var i = 0; i < 120; i++) P.push({ x: innerWidth / 2 + (Math.random() - .5) * 80, y: innerHeight * .4, vx: (Math.random() - .5) * 12, vy: -Math.random() * 12 - 4, r: Math.random() * Math.PI, vr: (Math.random() - .5) * .3, w: 6 + Math.random() * 6, h: 4 + Math.random() * 4, col: cols[i % 3] });
    var t0 = performance.now();
    (function frame(t) {
      var dt = Math.min(2, (t - (frame.last || t)) / 16.7); frame.last = t;
      x.clearRect(0, 0, innerWidth, innerHeight);
      P.forEach(function (p) {
        p.vy += .35 * dt; p.vx *= .99; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
        x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.col; x.globalAlpha = Math.max(0, 1 - (t - t0) / 2000);
        x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); x.restore();
      });
      if (t - t0 < 2000) requestAnimationFrame(frame); else c.remove();
    })(t0);
  }
  window.onBack = function () {
    var v = document.getElementById('viewer');
    if (!v.hidden) { v.hidden = true; v.innerHTML = ''; return true; }
    if (!document.getElementById('sheet').hidden) { document.getElementById('sheet').hidden = true; return true; }
    if (stack.length === 1 && ui.tab !== 'lista') { tab('lista'); return true; }
    return back();
  };

  document.getElementById('tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (b) tab(b.dataset.tab);
  });

  function render(dir) {
    var cur = stack[stack.length - 1];
    view.classList.remove('anim-fwd', 'anim-back', 'anim-tab');
    if (dir) { void view.offsetWidth; view.classList.add('anim-' + dir); }
    document.body.classList.toggle('sub', stack.length > 1);
    Array.prototype.forEach.call(document.querySelectorAll('#tabs button'), function (b) { b.classList.toggle('on', b.dataset.tab === ui.tab); });
    view.oninput = view.onchange = null;
    view.innerHTML = VIEWS[cur.name](cur.params);
    if (AFTER[cur.name]) AFTER[cur.name](cur.params);
    makeCollapsible(cur.name);
  }

  /* ---------- sezioni che si aprono e si chiudono ---------- */
  /** Mini sezione apribile dentro un riquadro. */
  function mini(title, body) { return '<div class="mini sub"><button class="mini-h">' + esc(title) + '</button><div class="mini-b">' + body + '</div></div>'; }
  function secKey(name, title) { return name + ':' + String(title || '').replace(/\(.*?\)|\d+/g, '').trim().toLowerCase(); }
  function makeCollapsible(name) {
    var closed = db.chiuse || {};
    Array.prototype.forEach.call(view.querySelectorAll('.card'), function (c) {
      var h3 = c.querySelector(':scope > h3, :scope > .card-h > h3'); if (!h3) return;
      var k = secKey(name, h3.textContent);
      c.classList.add('coll'); c.dataset.sec = k; h3.setAttribute('role', 'button'); h3.tabIndex = 0;
      if (closed[k]) c.classList.add('closed');
      h3.setAttribute('aria-expanded', closed[k] ? 'false' : 'true');
    });
    // mini sezioni (esercizi della scaletta, parti di un riquadro)
    Array.prototype.forEach.call(view.querySelectorAll('.mini'), function (m) {
      var hd = m.querySelector('.mini-h'); if (!hd) return;
      var k = m.dataset.sk || secKey(name, 'mini:' + hd.textContent);
      m.dataset.sec = k; m.classList.add('coll');
      var isC = m.dataset.sk ? (k in closed ? !!closed[k] : !!closed[name + ':tutti']) : !!closed[k];
      if (isC) m.classList.add('closed');
    });
    // cronologia: il riquadro della stagione si riduce alla prima riga
    var hero = view.querySelector('.hero');
    if (hero) { hero.dataset.sec = name + ':hero'; hero.classList.add('coll'); if (closed[name + ':hero']) hero.classList.add('closed'); }
    // nella cronologia: i mesi raccolgono gli allenamenti che seguono
    Array.prototype.forEach.call(view.querySelectorAll('.month'), function (m) {
      var g = document.createElement('div'); g.className = 'mgroup';
      while (m.nextElementSibling && !m.nextElementSibling.classList.contains('month')) g.appendChild(m.nextElementSibling);
      m.parentNode.insertBefore(g, m.nextSibling);
      var k = secKey(name, m.firstElementChild ? m.firstElementChild.textContent : m.textContent);
      m.classList.add('coll'); m.dataset.sec = k; m.setAttribute('role', 'button');
      if (closed[k]) { m.classList.add('closed'); g.hidden = true; }
    });
    // «Riduci tutto / Espandi tutto» in cima quando le sezioni sono tante
    var all = view.querySelectorAll('.coll'), top = view.querySelector('.top');
    if (all.length >= 3 && top) {
      var anyOpen = Array.prototype.some.call(all, function (c) { return !c.classList.contains('closed'); });
      var b = document.createElement('button'); b.className = 'collall'; b.dataset.view = name;
      b.textContent = anyOpen ? 'Riduci tutto' : 'Espandi tutto'; b.dataset.mode = anyOpen ? 'close' : 'open';
      top.appendChild(b);
    }
  }
  function setAll(name, close) {
    db.chiuse = db.chiuse || {};
    Array.prototype.forEach.call(view.querySelectorAll('.coll'), function (el) {
      el.classList.toggle('closed', close);
      if (el.classList.contains('month') && el.nextElementSibling && el.nextElementSibling.classList.contains('mgroup')) el.nextElementSibling.hidden = close;
      if (close) db.chiuse[el.dataset.sec] = 1; else delete db.chiuse[el.dataset.sec];
    });
    // la scaletta ricorda la scelta anche per gli altri allenamenti
    Object.keys(db.chiuse).forEach(function (k) { if (/^sb:/.test(k)) delete db.chiuse[k]; });
    if (close) db.chiuse[name + ':tutti'] = 1; else delete db.chiuse[name + ':tutti'];
    persist(); N.tick();
    var b = view.querySelector('.collall'); if (b) { b.textContent = close ? 'Espandi tutto' : 'Riduci tutto'; b.dataset.mode = close ? 'open' : 'close'; }
  }
  function toggleSection(el) {
    var k = el.dataset.sec, isClosed = !el.classList.contains('closed');
    el.classList.toggle('closed', isClosed);
    if (el.classList.contains('month') && el.nextElementSibling && el.nextElementSibling.classList.contains('mgroup')) el.nextElementSibling.hidden = isClosed;
    var h3 = el.querySelector('h3'); if (h3) h3.setAttribute('aria-expanded', isClosed ? 'false' : 'true');
    db.chiuse = db.chiuse || {};
    if (/^sb:/.test(k)) db.chiuse[k] = isClosed ? 1 : 0; // la scaletta ha un valore predefinito: salvo anche le aperture
    else if (isClosed) db.chiuse[k] = 1; else delete db.chiuse[k];
    persist(); N.tick();
    var b = view.querySelector('.collall');
    if (b) { var anyOpen = Array.prototype.some.call(view.querySelectorAll('.coll'), function (c) { return !c.classList.contains('closed'); }); b.textContent = anyOpen ? 'Riduci tutto' : 'Espandi tutto'; b.dataset.mode = anyOpen ? 'close' : 'open'; }
  }

  var BACK = '<button class="back" data-act="back" aria-label="Indietro"><svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg></button>';

  /* ---------- viste ---------- */
  var VIEWS = {}, AFTER = {};

  VIEWS.lista = function () {
    var all = sorted();
    var months = []; all.forEach(function (t) { var k = monthKey(t.date); if (months.indexOf(k) < 0) months.push(k); });
    var q = ui.q.trim().toLowerCase();
    var list = all.filter(function (t) {
      if (ui.mese && monthKey(t.date) !== ui.mese) return false;
      if (!q) return true;
      var hay = [t.titolo, t.luogo, t.obiettivo, t.note, (t.argomenti || []).join(' ')].concat((t.blocchi || []).map(function (b) { return b.titolo + ' ' + b.descrizione; })).join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
    var head = '<div class="top"><h1>' + (window.LOGO_BULLDOGS ? '<img class="brand-logo" src="' + window.LOGO_BULLDOGS + '" alt="">' : '') + 'Allenamenti</h1><div class="sub">U15 Bulldogs · ' + all.length + ' in archivio</div>' +
      (all.length ? '<div class="search"><input type="search" id="q" placeholder="Cerca esercizio o argomento" value="' + esc(ui.q) + '">' +
      '<select id="mese" aria-label="Mese"><option value="">Tutti i mesi</option>' +
      months.map(function (k) { return '<option value="' + k + '"' + (ui.mese === k ? ' selected' : '') + '>' + esc(monthLabel(k)) + '</option>'; }).join('') +
      '</select></div>' : '') + '</div>';
    if (!all.length) {
      return head + '<div class="empty"><h2>Ancora nessun allenamento</h2><p>Importa i PDF e le foto dei fogli dalla cartella di Drive, oppure scrivine uno nuovo.</p>' +
        '<div class="row" style="max-width:420px;margin:20px auto 0"><button class="btn accent" data-act="import">Importa file</button><button class="btn" data-act="new">Nuovo</button></div></div>';
    }
    var html = head, last = null; itemIdx = 0;
    if (ui.update) html += '<button class="banner new" data-act="getupdate">Nuova versione v' + ui.update.n + ' dell\'app: tocca per scaricarla →</button>';
    if (!q && !ui.mese) html += heroHtml();
    if (!list.length) html += '<div class="empty"><p>Nessun allenamento trovato.</p></div>';
    var fut = list.filter(isFuture).reverse(), past = list.filter(function (t) { return !isFuture(t); });
    if (fut.length) {
      html += '<div class="month"><span>In programma</span><span>' + fut.length + '</span></div>';
      fut.forEach(function (t) { html += itemHtml(t, true); });
    }
    past.forEach(function (t) {
      var k = monthKey(t.date);
      if (k !== last) {
        var n = past.filter(function (x) { return monthKey(x.date) === k; }).length;
        html += '<div class="month"><span>' + esc(monthLabel(k)) + '</span><span>' + n + '</span></div>'; last = k;
      }
      html += itemHtml(t, false);
    });
    if (backupOld() && !q && !ui.mese) html = html.replace('</div></div>', '</div></div><button class="banner" data-act="backupnow">Fai una copia di sicurezza dell\'archivio →</button>');
    return html + '<button class="fab" data-act="new">+ Nuovo</button>';
  };
  var itemIdx = 0;
  function heroHtml() {
    var nt = nextTrainingDate(), g = nextGame(), td = today();
    var planned = db.allenamenti.filter(function (t) { return t.date === nt; })[0];
    var todayT = db.allenamenti.filter(function (t) { return t.date === td; })[0];
    var st = done().filter(function (t) { return t.date && season(t.date) === season(td); });
    var mins = st.reduce(function (a, t) { return a + (durata(t) || 0); }, 0);
    var h = '<div class="hero"><div class="hero-top"><div><div class="k">Stagione ' + esc(season(td)) + '</div><div class="hero-n">' + st.length + ' <small>allenamenti · ' + String(Math.round(mins / 6) / 10).replace('.', ',') + 'h</small></div></div>' +
      (window.LOGO_BULLDOGS ? '<img class="hero-logo" src="' + window.LOGO_BULLDOGS + '" alt="Bulldogs">' : '') + '</div>';
    var rows = [];
    var lastT = done().filter(function (t) { return t.date; }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (a.modificato || '') < (b.modificato || '') ? 1 : -1; })[0];
    if (lastT && lastT !== todayT) rows.push(['Ultimo', fmtShort(lastT.date) + ' · ' + (lastT.titolo || 'Allenamento'), 'open', lastT.id]);
    if (Parser.weekdayDefaults(td) && !gameOn(td)) {
      rows.push(todayT ? ['Oggi', todayT.titolo || 'Allenamento', 'open', todayT.id] : ['Oggi', 'Allenamento senza scheda: scrivila', 'newon', td]);
    }
    if (nt !== td) rows.push(['Prossimo', fmtLong(nt) + (planned ? '' : ' · da preparare'), 'newon', nt]);
    if (g) rows.push(['Partita', fmtShort(g.data) + (g.ora ? ' ' + g.ora : '') + ' · ' + gameLabel(g), '', '']);
    h += rows.map(function (r) {
      return '<button class="hero-row' + (r[0] === 'Partita' ? ' game' : '') + '"' + (r[2] ? ' data-act="' + r[2] + '" data-' + (r[2] === 'open' ? 'id' : 'd') + '="' + esc(r[3]) + '"' : ' disabled') + '><span class="k">' + r[0] + '</span><span class="hv">' + esc(r[1]) + '</span>' + (r[2] ? '<span class="chev">›</span>' : '') + '</button>';
    }).join('');
    return h + '</div>';
  }
  function itemHtml(t, future) {
    var x = d(t.date);
    var nPdf = (t.allegati || []).filter(isPdf).length, nFoto = (t.allegati || []).length - nPdf;
    var meta = [t.luogo, fmtMin(durata(t)), (t.blocchi || []).length ? t.blocchi.length + ' esercizi' : '',
      (t.presenti || []).length ? t.presenti.length + ' presenti' : '', nPdf ? nPdf + ' PDF' : '', nFoto ? nFoto + ' foto' : ''].filter(Boolean).join(' · ');
    itemIdx++;
    return '<button class="item' + (future ? ' future' : '') + '" style="--i:' + Math.min(itemIdx, 12) + '" data-act="open" data-id="' + t.id + '"><div class="day"><b>' + (t.date ? x.getDate() : '?') + '</b><span>' + (t.date ? GG[x.getDay()] : '') + '</span></div>' +
      '<div class="main"><div class="t">' + esc(t.titolo || 'Allenamento') + (t.voto ? ' <span class="mini-stars">' + '★'.repeat(t.voto) + '</span>' : '') + '</div><div class="m">' + esc(meta) + '</div>' +
      ((t.argomenti || []).length ? '<div class="tags">' + t.argomenti.map(function (g) { return '<span class="tag">' + esc(g) + '</span>'; }).join('') + '</div>' : '') +
      '</div></button>';
  }
  AFTER.lista = function () {
    var q = document.getElementById('q'), m = document.getElementById('mese');
    if (q) q.addEventListener('input', function () { ui.q = q.value; var pos = q.selectionStart; render(); var q2 = document.getElementById('q'); q2.focus(); q2.setSelectionRange(pos, pos); });
    if (m) m.addEventListener('change', function () { ui.mese = m.value; render(); });
  };

  VIEWS.dettaglio = function (p) {
    var t = byId(p.id); if (!t) return '<div class="top"><div class="top-row">' + BACK + '<h1>Non trovato</h1></div></div>';
    var info = [['Data', fmtLong(t.date)], ['Orario', t.inizio ? t.inizio + (t.fine ? '–' + t.fine : '') : '—'],
      ['Luogo', t.luogo || '—'], ['Durata', fmtMin(durata(t)) || '—']];
    if ((t.presenti || []).length) info.push(['Presenti', t.presenti.length + (db.rosa.length ? ' su ' + activePlayers().length : '')]);
    else if (t.atleti) info.push(['Atleti', t.atleti]);
    var gm = gameOn(t.date); if (gm) info.push(['Partita', gameLabel(gm)]);
    var h = '<div class="top"><div class="top-row">' + BACK + '<h1>' + esc(t.titolo || 'Allenamento') + '</h1>' +
      '<button class="icon-btn" data-act="share" aria-label="Condividi"><svg viewBox="0 0 24 24"><path d="M4 12v7h16v-7M12 3v12M7 8l5-5 5 5"/></svg></button></div>' +
      '<div class="sub">' + (isFuture(t) ? 'In programma · ' : '') + esc(season(t.date || today())) + ' · ' + esc(t.squadra || 'U15 Bulldogs') + '</div></div>';
    h += '<div class="card"><h3>Dati</h3><div class="grid">' + info.map(function (r) { return '<div><div class="k">' + r[0] + '</div><div class="v">' + esc(r[1]) + '</div></div>'; }).join('') + '</div>' +
      ((t.argomenti || []).length ? '<div class="tags" style="margin-top:12px">' + t.argomenti.map(function (g) { return '<button class="tag" data-act="tag" data-tag="' + esc(g) + '" style="border:0">' + esc(g) + '</button>'; }).join('') + '</div>' : '') + '</div>';
    if (t.daControllare) h += '<div class="banner static">La scaletta è stata letta da una foto scritta a mano: controllala in Modifica.<button class="btn small" data-act="checked">È giusta</button></div>';
    if (!isFuture(t)) h += '<div class="card rate"><h3>Com\'è andata</h3>' + stars(t.voto, 'rate') + '</div>';
    if (!isFuture(t)) h += presenceCard(t);
    if (t.obiettivo) h += '<div class="card"><h3>Obiettivo</h3><div class="text">' + esc(t.obiettivo) + '</div></div>';
    if ((t.blocchi || []).length) {
      h += '<div class="card"><h3>Scaletta <span class="count">' + t.blocchi.length + '</span></h3>' + t.blocchi.map(function (b, bi) {
        var body = !!(b.descrizione || (b.varianti || []).length || (b.disegni || []).length || b.lettura);
        return '<div class="sblock' + (body ? ' mini' : '') + '" data-sk="sb:' + esc(t.id) + ':' + bi + '"><div class="time' + (body ? ' mini-h' : '') + '"><b>' + (b.minuti ? b.minuti + "'" : '') + '</b>' + esc(b.inizio || '') + '</div><div class="sb-c">' +
          (b.fase && b.fase !== b.titolo ? '<div class="fase">' + esc(b.fase) + '</div>' : '') +
          '<div class="sb-top"><button class="bt linkish" data-act="exopen" data-k="' + esc(exKey(b.titolo)) + '">' + esc(b.titolo || '—') + '</button>' + (body ? '<button class="sb-tog mini-h" aria-label="Apri o chiudi"></button>' : '') + '</div>' +
          '<div class="mini-b">' + (b.descrizione ? '<div class="text">' + esc(b.descrizione) + '</div>' : '') +
          (b.varianti || []).map(function (v) { return '<div class="var">Variante: ' + esc(v) + '</div>'; }).join('') +
          ((b.disegni || []).length ? '<div class="bthumbs">' + b.disegni.map(function (dg) { return '<button data-act="view" data-s="' + esc(dg.s) + '"><img src="' + esc(N.url(dg.s)) + '" alt="Disegno" loading="lazy"></button>'; }).join('') + '</div>' +
            readingHtml(b.disegni) : '') + (b.lettura ? '<details class="lettura"><summary>Lettura del disegno</summary><div class="text">' + esc(b.lettura) + '</div><div class="hint">Letta da Claude.</div></details>' : '') + '</div></div></div>';
      }).join('') + '</div>';
    }
    if (t.note) h += '<div class="card"><h3>Note</h3><div class="text">' + esc(t.note) + '</div></div>';
    (t.allegati || []).forEach(function (a) {
      if (a.testo) h += '<details class="card ocr"><summary>Testo letto da «' + esc(a.name) + '»</summary><div class="text">' + esc(a.testo) + '</div></details>';
    });
    if ((t.allegati || []).length) {
      h += '<div class="card"><h3>File</h3><div class="files">' + t.allegati.map(function (f) {
        var u = N.url(f.stored);
        var ph = isPdf(f) ? '<canvas data-pdf="' + esc(f.stored) + '"></canvas>' : (u ? '<img src="' + esc(u) + '" alt="" loading="lazy">' : '<span class="pdf-badge">?</span>');
        return '<button class="file" data-act="view" data-s="' + esc(f.stored) + '"><div class="ph">' + ph + '</div><div class="fn">' + (f.attivazione ? 'Attivazione · ' : '') + esc(f.name) + '</div></button>';
      }).join('') + '</div></div>';
    }
    h += '<div class="card menu"><h3>Lettura con Claude</h3><p>' + (t.lettoClaude ? 'Scaletta e disegni letti da Claude. Puoi rifarlo quando vuoi.' : 'Claude legge il foglio (anche scritto a mano) e scrive esercizi, varianti e la lettura di ogni disegno.') + '</p>' +
      '<div class="row"><button class="btn" data-act="sendclaude" data-id="' + t.id + '">1 · Invia a Claude</button><button class="btn accent" data-act="pasteclaude">2 · Incolla risposta</button></div></div>';
    h += '<div class="row" style="margin-top:4px"><button class="btn" data-act="dup" data-id="' + t.id + '">Duplica</button><button class="btn primary" data-act="edit" data-id="' + t.id + '">Modifica</button></div>' +
      '<button class="btn danger block" style="margin-top:8px;border:0;background:none" data-act="del" data-id="' + t.id + '">Elimina allenamento</button>';
    return h;
  };
  /** Lettura automatica dei disegni (giocatori, palla, frecce). */
  function readingHtml(list) {
    var withText = (list || []).filter(function (dg) { return dg.l; });
    if (!withText.length) return '';
    return '<details class="lettura"><summary>Lettura ' + (withText.length > 1 ? 'dei disegni' : 'del disegno') + '</summary>' +
      withText.map(function (dg, i) { return (withText.length > 1 ? '<div class="k">Disegno ' + (i + 1) + '</div>' : '') + '<div class="text">' + esc(dg.l) + '</div>'; }).join('') +
      '<div class="hint">Letta in automatico dal disegno: controllala.</div></details>';
  }
  function presenceCard(t) {
    var ps = activePlayers();
    var pres = t.presenti || [];
    // chi era presente ma ora è uscito dalla rosa resta visibile in questo allenamento
    db.rosa.forEach(function (p) { if (p.uscito && pres.indexOf(p.id) >= 0) ps.push(p); });
    if (!ps.length) return '<div class="card"><h3>Presenze</h3><p class="hint" style="margin:0 0 10px">Aggiungi i ragazzi nella rosa per segnare chi c\'era.</p><button class="btn block" data-act="rosa">Prepara la rosa</button></div>';
    return '<div class="card"><div class="card-h"><h3>Presenze <span class="count">' + pres.length + '/' + ps.length + '</span></h3>' +
      '<button class="btn small" data-act="allp">' + (pres.length === ps.length ? 'Nessuno' : 'Tutti') + '</button></div><div class="chips">' +
      ps.map(function (p) { return '<button class="chip' + (pres.indexOf(p.id) >= 0 ? ' on' : '') + '" data-act="pres" data-p="' + p.id + '">' + esc(playerName(p)) + '</button>'; }).join('') + '</div>' +
      (pres.length ? (function () {
        var yes = ps.filter(function (p) { return pres.indexOf(p.id) >= 0; }), no = ps.filter(function (p) { return pres.indexOf(p.id) < 0 && !(t.date < joinDate(p)); });
        return mini('Presenti (' + yes.length + ')', '<div class="plist">' + yes.map(function (p) { return '<span>' + esc(playerName(p)) + '</span>'; }).join('') + '</div>') +
          (no.length ? mini('Assenti (' + no.length + ')', '<div class="plist off">' + no.map(function (p) { return '<span>' + esc(playerName(p)) + '</span>'; }).join('') + '</div>') : '');
      })() : '<p class="hint" style="margin:10px 0 0">Tocca i nomi di chi c\'era.</p>') +
      '<button class="btn block" style="margin-top:10px" data-act="presenze">Resoconto presenze</button></div>';
  }
  AFTER.dettaglio = function () {
    Array.prototype.forEach.call(view.querySelectorAll('canvas[data-pdf]'), function (c) { pdfThumb(c.dataset.pdf, c); });
  };

  /* modifica / nuovo */
  var draft = null;
  VIEWS.modifica = function (p) {
    if (!draft || draft._for !== (p.id || 'new')) {
      var base = p.id ? clone(byId(p.id)) : null;
      if (!base) {
        var dt = nextTrainingDate(), def = Parser.weekdayDefaults(dt) || {};
        base = { id: null, date: dt, titolo: '', squadra: 'U15 Bulldogs', luogo: def.luogo || '', inizio: def.inizio || '', fine: def.fine || '', durata: null, atleti: '', obiettivo: '', note: '', blocchi: [], argomenti: [], allegati: [], fonte: 'app' };
      }
      draft = base; draft._for = p.id || 'new';
    }
    var t = draft;
    function f(k, label, type, extra) {
      return '<label class="f"><span>' + label + '</span><input type="' + (type || 'text') + '" data-k="' + k + '" value="' + esc(t[k] == null ? '' : t[k]) + '"' + (extra || '') + '></label>';
    }
    var h = '<div class="top"><div class="top-row">' + BACK + '<h1>' + (p.id ? 'Modifica' : 'Nuovo allenamento') + '</h1></div></div>';
    h += '<div class="card">' + f('titolo', 'Titolo', 'text', ' placeholder="Es. Difesa su palla"') +
      '<div class="cols">' + f('date', 'Data', 'date') + f('luogo', 'Luogo') + '</div>' +
      '<div class="cols3">' + f('inizio', 'Inizio', 'time') + f('fine', 'Fine', 'time') + f('durata', 'Minuti', 'number', ' inputmode="numeric"') + '</div>' +
      f('atleti', 'Atleti presenti', 'text', ' placeholder="Es. 10"') +
      '<label class="f"><span>Argomenti</span><input type="text" data-k="argomenti" value="' + esc((t.argomenti || []).join(', ')) + '" placeholder="Es. Passaggio, Difesa su palla"><div class="hint">Separali con una virgola</div></label>' +
      '<label class="f"><span>Obiettivo</span><textarea data-k="obiettivo">' + esc(t.obiettivo) + '</textarea></label>' +
      '<label class="f"><span>Note</span><textarea data-k="note" placeholder="Com\'è andata, chi mancava…">' + esc(t.note) + '</textarea></label>' +
      '<div class="f"><span class="lbl">Voto</span>' + stars(t.voto, 'drate') + '</div></div>';
    h += '<div class="card"><h3>Scaletta</h3>' + (t.blocchi || []).map(function (b, i) {
      return '<div class="bedit"><div class="bh"><input type="number" inputmode="numeric" data-b="' + i + '" data-bk="minuti" value="' + esc(b.minuti || '') + '" aria-label="Minuti" placeholder="min">' +
        '<span class="grow">Esercizio ' + (i + 1) + '</span>' +
        '<button class="icon-btn" data-act="bup" data-i="' + i + '" aria-label="Sposta su"><svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg></button>' +
        '<button class="icon-btn" data-act="bdel" data-i="' + i + '" aria-label="Togli esercizio"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
        '<input type="text" data-b="' + i + '" data-bk="titolo" value="' + esc(b.titolo) + '" placeholder="Nome esercizio">' +
        '<textarea data-b="' + i + '" data-bk="descrizione" placeholder="Descrizione">' + esc(b.descrizione) + '</textarea>' +
        '<textarea data-b="' + i + '" data-bk="varianti" placeholder="Varianti (una per riga)" style="min-height:48px">' + esc((b.varianti || []).join('\n')) + '</textarea></div>';
    }).join('') + '<div class="row"><button class="btn" data-act="badd">+ Nuovo esercizio</button><button class="btn" data-act="blib">Dalla libreria</button></div>' +
      ((t.allegati || []).some(function (a) { return isPdf(a) || N.canOcr(); }) && (t.allegati || []).length ? '<button class="btn block" style="margin-top:8px" data-act="reparse">Rileggi la scaletta dai file</button>' : '') + '</div>';
    h += '<div class="card"><h3>File</h3>' + (t.allegati || []).map(function (a, i) {
      return '<div class="imp"><div class="main">' + esc(a.name) + '</div><button class="icon-btn" data-act="adel" data-i="' + i + '" aria-label="Togli file"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>';
    }).join('') + '<button class="btn block" data-act="aadd">+ Aggiungi PDF o foto</button></div>';
    h += '<button class="btn accent block" data-act="save">Salva allenamento</button>';
    return h;
  };
  AFTER.modifica = function () {
    view.oninput = function (e) {
      var el = e.target;
      if (el.dataset.k) {
        var k = el.dataset.k, v = el.value;
        if (k === 'argomenti') draft.argomenti = v.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
        else if (k === 'durata') draft.durata = v ? +v : null;
        else draft[k] = v;
        if ((k === 'inizio' || k === 'fine') && draft.inizio && draft.fine) {
          var m = Parser.minutesBetween(draft.inizio, draft.fine);
          if (m) { draft.durata = m; var dEl = view.querySelector('[data-k=durata]'); if (dEl) dEl.value = m; }
        }
      } else if (el.dataset.b != null) {
        var b = draft.blocchi[+el.dataset.b], bk = el.dataset.bk;
        if (bk === 'varianti') b.varianti = el.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
        else if (bk === 'minuti') b.minuti = el.value ? +el.value : null;
        else b[bk] = el.value;
      }
    };
  };

  /* importazione */
  var imp = null; // { stage, done, total, groups, senzaData }
  VIEWS.importa = function () {
    var h = '<div class="top"><div class="top-row">' + BACK + '<h1>Importa file</h1></div></div>';
    if (!imp || imp.stage === 'idle') {
      return h + '<div class="card menu"><p>Scegli i PDF e le foto degli allenamenti, anche tutti insieme dalla cartella <b>02 - Allenamenti</b> di Drive (nel selettore tocca Drive, poi tieni premuto per sceglierne più di uno).</p>' +
        '<p>Data e titolo li prendo dal nome del file («20261124 - Passaggio.pdf»). Dai PDF fatti al PC leggo anche luogo, orario e scaletta. I file con la stessa data finiscono nello stesso allenamento; quelli già importati li salto.</p>' +
        '<button class="btn accent block" data-act="pick">Scegli i file</button></div>';
    }
    if (imp.stage === 'reading') {
      return h + '<div class="card"><b>' + esc(imp.what || 'Leggo i file…') + '</b><div class="progress"><i style="width:' + Math.round(imp.done / Math.max(1, imp.total) * 100) + '%"></i></div><div class="hint">' + imp.done + ' di ' + imp.total + '</div></div>';
    }
    var g = imp.groups, sd = imp.senzaData;
    var nSel = g.filter(function (x) { return x.sel; }).length + sd.filter(function (x) { return x.sel && x.date; }).length;
    h += '<div class="card">' + (g.length ? '' : '<p class="hint">Nessun file con la data nel nome.</p>') + g.map(function (x, i) {
      var t = x.t, badge = x.status === 'new' ? '<span class="badge">nuovo</span>' : x.status === 'merge' ? '<span class="badge merge">aggiunge file</span>' : '<span class="badge skip">già presente</span>';
      return '<div class="imp"><input type="checkbox" data-gi="' + i + '"' + (x.sel ? ' checked' : '') + (x.status === 'skip' ? ' disabled' : '') + '>' +
        '<div class="main"><div class="t"><b>' + esc(fmtShort(t.date)) + '</b> · ' + esc(t.titolo) + badge + '</div>' +
        '<div class="m hint">' + esc([t.luogo, fmtMin(t.durata), t.blocchi.length ? t.blocchi.length + (t.daControllare ? ' esercizi letti dalla foto' : ' esercizi letti') : '', t.allegati.length + ' file'].filter(Boolean).join(' · ')) + '</div>' +
        (x.game ? '<div class="hint warn">Quel giorno c\'era la partita ' + esc(gameLabel(x.game)) + '</div>' : '') + '</div></div>';
    }).join('') + '</div>';
    if (sd.length) {
      h += '<div class="card"><h3>Senza data nel nome</h3><p class="hint" style="margin-top:-4px">Metti la data per importarli.</p>' + sd.map(function (x, i) {
        return '<div class="imp"><input type="checkbox" data-si="' + i + '"' + (x.sel ? ' checked' : '') + '><div class="main"><div>' + esc(x.file.name) + '</div>' +
          '<input type="date" data-sd="' + i + '" value="' + esc(x.date || '') + '" style="margin-top:6px"></div></div>';
      }).join('') + '</div>';
    }
    h += '<div class="row"><button class="btn" data-act="pick">Altri file</button><button class="btn accent" data-act="impok"' + (nSel ? '' : ' disabled') + '>Importa ' + nSel + '</button></div>';
    return h;
  };
  AFTER.importa = function () {
    view.onchange = function (e) {
      var el = e.target;
      if (el.dataset.gi != null) imp.groups[+el.dataset.gi].sel = el.checked;
      else if (el.dataset.si != null) imp.senzaData[+el.dataset.si].sel = el.checked;
      else if (el.dataset.sd != null) { var x = imp.senzaData[+el.dataset.sd]; x.date = el.value; x.sel = !!el.value; }
      else return;
      render();
    };
  };

  function knownFiles() {
    var s = {};
    db.allenamenti.forEach(function (t) { (t.allegati || []).forEach(function (a) { s[a.name.toLowerCase()] = true; }); });
    return s;
  }
  function processPicked(list) {
    var prevPending = imp && imp.stage === 'review' ? imp.pendingFiles : [];
    imp = { stage: 'reading', done: 0, total: list.length, groups: [], senzaData: [], pendingFiles: prevPending.slice() };
    render();
    var seen = {}; prevPending.forEach(function (f) { seen[f.name.toLowerCase()] = true; });
    var known = knownFiles(), canOcr = N.canOcr();
    imp.dupEarly = 0;
    var chain = Promise.resolve();
    list.forEach(function (f) {
      chain = chain.then(function () {
        var key = f.name.toLowerCase();
        if (seen[key] || known[key]) { if (known[key]) imp.dupEarly++; N.del(f.stored); return; }
        seen[key] = true;
        if (!isPdf(f)) {
          if (!canOcr) { imp.pendingFiles.push(f); return; }
          imp.what = 'Leggo il testo delle foto…';
          return ocrText(f.stored).then(function (tx) { if (tx) f.ocr = tx; imp.pendingFiles.push(f); });
        }
        imp.what = 'Leggo i PDF…';
        return pdfText(f.stored).then(function (txt) { f.pdfText = txt; f.pdf = Parser.parsePdfText(txt); }, function () { f.pdf = null; })
          .then(function () {
            if (!f.pdf || !f.pdf.blocchi.length) return;
            imp.what = 'Ritaglio i disegni…';
            return pdfDiagramsFor(f.stored, f.pdf.blocchi.length).then(function (per) {
              per.forEach(function (list, k) { if (list.length) f.pdf.blocchi[k].disegni = list; });
            }, function () {});
          })
          .then(function () { imp.pendingFiles.push(f); });
      }).then(function () { imp.done++; if (stack[stack.length - 1].name === 'importa') render(); });
    });
    chain.then(function () { buildReview(); });
  }
  function buildReview() {
    var known = knownFiles();
    var fresh = imp.pendingFiles.filter(function (f) { return !known[f.name.toLowerCase()]; });
    var dup = imp.pendingFiles.length - fresh.length + (imp.dupEarly || 0);
    imp.pendingFiles.forEach(function (f) { if (known[f.name.toLowerCase()]) N.del(f.stored); });
    imp.pendingFiles = fresh;
    var res = Parser.groupImports(fresh);
    imp.groups = res.trainings.map(function (t) {
      var ex = db.allenamenti.filter(function (a) { return a.date === t.date; })[0];
      return { t: t, existing: ex ? ex.id : null, status: ex ? 'merge' : 'new', sel: true, game: gameOn(t.date) };
    });
    imp.senzaData = res.senzaData.map(function (x) { return { file: x.file, date: '', sel: false }; });
    imp.dup = dup;
    imp.stage = 'review';
    if (dup) toast(dup + (dup === 1 ? ' file era già' : ' file erano già') + ' in archivio: saltati');
    render();
  }
  function applyImport() {
    var n = 0, m = 0;
    imp.groups.forEach(function (x) {
      if (!x.sel) { x.t.allegati.forEach(function (a) { N.del(a.stored); }); return; }
      if (x.existing) {
        var e = byId(x.existing);
        e.allegati = (e.allegati || []).concat(x.t.allegati);
        if (!(e.blocchi || []).length && x.t.blocchi.length) { e.blocchi = x.t.blocchi; if (x.t.daControllare) e.daControllare = true; }
        x.t.argomenti.forEach(function (g) { if ((e.argomenti || []).indexOf(g) < 0) (e.argomenti = e.argomenti || []).push(g); });
        e.modificato = new Date().toISOString(); m++;
      } else {
        var t = x.t; t.id = uid(); t.creato = t.modificato = new Date().toISOString(); if (t.allegati.some(isPdf)) { t.disegniFatti = true; t.disegniV = 2; } db.allenamenti.push(t); n++;
      }
    });
    imp.senzaData.forEach(function (x) {
      if (!(x.sel && x.date)) { N.del(x.file.stored); return; }
      var r = Parser.groupImports([{ name: x.date.replace(/-/g, '') + ' - ' + x.file.name, stored: x.file.stored, mime: x.file.mime, size: x.file.size, pdf: x.file.pdf }]).trainings[0];
      r.allegati[0].name = x.file.name;
      var e = db.allenamenti.filter(function (a) { return a.date === r.date; })[0];
      if (e) { e.allegati = (e.allegati || []).concat(r.allegati); m++; }
      else { r.id = uid(); r.creato = r.modificato = new Date().toISOString(); db.allenamenti.push(r); n++; }
    });
    persist();
    imp = null;
    var msg = (n ? n + (n === 1 ? ' allenamento nuovo' : ' allenamenti nuovi') : '') + (n && m ? ', ' : '') + (m ? m + (m === 1 ? ' aggiornato' : ' aggiornati') : '');
    toast(msg || 'Niente da importare');
    tab('lista');
  }

  VIEWS.esercizi = function () {
    var all = exercises();
    var h = '<div class="top"><h1>Esercizi</h1><div class="sub">' + all.length + ' esercizi dalle scalette</div>' +
      (all.length ? '<div class="search"><input type="search" id="eq" placeholder="Cerca esercizio" value="' + esc(ui.eq || '') + '">' +
      '<select id="eord" aria-label="Ordine"><option value="n"' + (ui.eord !== 'last' && ui.eord !== 'az' ? ' selected' : '') + '>Più usati</option><option value="last"' + (ui.eord === 'last' ? ' selected' : '') + '>Da più tempo</option><option value="az"' + (ui.eord === 'az' ? ' selected' : '') + '>A-Z</option><option value="cat"' + (ui.eord === 'cat' ? ' selected' : '') + '>Per argomento</option></select></div>' : '') + '</div>';
    if (!all.length) return h + '<div class="empty"><h2>Nessun esercizio</h2><p>Gli esercizi arrivano dalle scalette: importa i PDF fatti al PC o scrivi la scaletta di un allenamento.</p></div>';
    var q = (ui.eq || '').toLowerCase().trim();
    all.forEach(function (e) { e.cat = exCat(e); e.ba = fromBA(e); });
    var counts = {}; all.forEach(function (e) { if (!ui.eba || e.ba) counts[e.cat] = (counts[e.cat] || 0) + 1; });
    var nBA = all.filter(function (e) { return e.ba; }).length;
    h += '<div class="fchips">' +
      '<button class="chip' + (ui.eba ? ' on' : '') + '" data-act="eba">Basket Archive <small>' + nBA + '</small></button>' +
      '<button class="chip' + (!ui.ecat ? ' on' : '') + '" data-act="ecat" data-c="">Tutti</button>' +
      CATEGORIE.concat([CAT_ALTRO]).filter(function (c) { return counts[c.id]; }).map(function (c) {
        return '<button class="chip' + (ui.ecat === c.id ? ' on' : '') + '" data-act="ecat" data-c="' + c.id + '">' + esc(c.n) + ' <small>' + counts[c.id] + '</small></button>';
      }).join('') + '</div>';
    var list = all.filter(function (e) {
      if (ui.eba && !e.ba) return false;
      if (ui.ecat && e.cat !== ui.ecat) return false;
      return !q || (Object.keys(e.nomi).join(' ') + ' ' + (e.desc || '')).toLowerCase().indexOf(q) >= 0;
    });
    list.sort(ui.eord === 'last' ? function (a, b) { return (a.last || '9') < (b.last || '9') ? -1 : 1; } :
      ui.eord === 'cat' ? function (a, b) { return CATEGORIE.indexOf(catById(a.cat)) - CATEGORIE.indexOf(catById(b.cat)) || b.uses.length - a.uses.length; } :
      ui.eord === 'az' ? function (a, b) { return a.name.localeCompare(b.name, 'it'); } :
      function (a, b) { return b.uses.length - a.uses.length || (a.last < b.last ? 1 : -1); });
    var todo = trainingsToAnalyze();
    if (!q && todo.length) h += '<div class="card menu"><h3>Disegni degli esercizi</h3><p>Ritaglio e leggo i disegni dai PDF di ' + todo.length + (todo.length === 1 ? ' allenamento' : ' allenamenti') + ': giocatori, palla, frecce.</p>' +
      (ui.analyzing ? '<div class="progress"><i style="width:' + Math.round(ui.analyzing.done / ui.analyzing.total * 100) + '%"></i></div><div class="hint">Analizzo ' + ui.analyzing.done + ' di ' + ui.analyzing.total + '…</div>' : '<button class="btn accent block" data-act="analyze">Analizza i disegni</button>') + '</div>';
    var dups = q || ui.ecat || ui.eba ? [] : duplicates(all);
    if (dups.length) {
      h += '<div class="card dups"><div class="card-h"><h3>Forse sono lo stesso esercizio <span class="count">' + dups.length + '</span></h3></div>' +
        dups.slice(0, 5).map(function (d, i) {
          var dr = d.draw, pct = dr ? Math.round(dr.s * 100) : null;
          var pics = dr ? '<div class="dpair"><button class="dimg" data-act="view" data-s="' + esc(dr.a.s) + '"><img src="' + esc(N.url(dr.a.s)) + '" alt=""><span>' + esc(d.a.name) + '</span></button>' +
            '<button class="dimg" data-act="view" data-s="' + esc(dr.b.s) + '"><img src="' + esc(N.url(dr.b.s)) + '" alt=""><span>' + esc(d.b.name) + '</span></button></div>' +
            '<div class="dsim ' + (dr.s >= .8 ? 'hi' : dr.s >= .6 ? 'mid' : 'lo') + '"><i style="width:' + pct + '%"></i><span>' + esc(Diagrams.label(dr.s)) + ' · ' + pct + '%</span></div>' : '';
          return '<div class="dup">' + pics + '<div class="dup-n"><b>' + esc(d.a.name) + '</b> <span class="hint">' + d.a.uses.length + '×</span><br><b>' + esc(d.b.name) + '</b> <span class="hint">' + d.b.uses.length + '×</span>' +
            (dr ? '' : '<div class="hint">' + (d.a.disegni && d.b.disegni ? 'Disegni su campi diversi (intero e metà): non confrontabili' : 'Manca il disegno di almeno uno dei due') + '</div>') + '</div>' +
            '<div class="row"><button class="btn small" data-act="dupno" data-pair="' + esc(d.pair) + '">Sono diversi</button><button class="btn small primary" data-act="dupyes" data-i="' + i + '">Unisci</button></div></div>';
        }).join('') + (dups.length > 5 ? '<p class="hint">Unisci o scarta questi e ti propongo gli altri.</p>' : '') + '</div>';
      ui.dups = dups;
    }
    var lastCat = null, idx = 0;
    return h + (list.length ? list.map(function (e) {
      var head = '';
      if (ui.eord === 'cat' && e.cat !== lastCat) { lastCat = e.cat; head = '<div class="month"><span>' + esc(catById(e.cat).n) + '</span></div>'; }
      var um = usualMin(e), nn = Object.keys(e.nomi).length, dg = (e.disegni || [])[0];
      var meta = [um ? um + "'" : '', e.uses.length + (e.uses.length === 1 ? ' volta' : ' volte'), e.last ? 'ultima ' + fmtShort(e.last) : 'in programma', nn > 1 ? nn + ' nomi' : ''].filter(Boolean).join(' · ');
      return head + '<button class="excard" style="--i:' + Math.min(idx++, 12) + '" data-act="exopen" data-k="' + esc(e.key) + '">' +
        '<div class="exthumb">' + (dg ? '<img src="' + esc(N.url(dg.s)) + '" alt="" loading="lazy">' : '<span>' + esc(catById(e.cat).n.charAt(0)) + '</span>') + '</div>' +
        '<div class="main"><div class="t">' + esc(e.name) + '</div><div class="m">' + esc(meta) + '</div>' +
        '<div class="tags"><span class="tag">' + esc(catById(e.cat).n) + '</span>' + (e.ba ? '<span class="tag gold">Basket Archive</span>' : '') + '</div></div></button>';
    }).join('') : '<div class="empty"><p>Nessun esercizio trovato.</p></div>');
  };
  AFTER.esercizi = function () {
    if (!ui.analyzing && !ui.autoAnalyzed && trainingsToAnalyze().length) { ui.autoAnalyzed = true; setTimeout(analyzeAll, 300); }
    var q = document.getElementById('eq'), o = document.getElementById('eord');
    if (q) q.addEventListener('input', function () { ui.eq = q.value; var pos = q.selectionStart; render(); var q2 = document.getElementById('eq'); q2.focus(); q2.setSelectionRange(pos, pos); });
    if (o) o.addEventListener('change', function () { ui.eord = o.value; render(); });
  };
  VIEWS.esercizio = function (p) {
    var e = exercises().filter(function (x) { return x.key === p.k; })[0];
    if (!e) return '<div class="top"><div class="top-row">' + BACK + '<h1>Esercizio</h1></div></div><div class="empty"><p>Non è in nessuna scaletta.</p></div>';
    var mins = e.uses.map(function (u) { return u.b.minuti || 0; }).filter(Boolean);
    var vars = []; e.uses.forEach(function (u) { (u.b.varianti || []).forEach(function (v) { if (vars.indexOf(v) < 0) vars.push(v); }); });
    var cat = catById(exCat(e)), ba = fromBA(e);
    var dates = e.uses.map(function (u) { return u.date; }).filter(Boolean).sort();
    var h = '<div class="top"><div class="top-row">' + BACK + '<h1>' + esc(e.name) + '</h1></div>' +
      '<div class="tags" style="margin-top:6px"><button class="tag" data-act="excat" data-k="' + esc(e.key) + '">' + esc(cat.n) + ' ✎</button>' + (ba ? '<span class="tag gold">Basket Archive</span>' : '') + '</div></div>';
    var mn = mins.length ? Math.min.apply(null, mins) : null, mx = mins.length ? Math.max.apply(null, mins) : null;
    h += '<div class="kpis"><div class="kpi"><b>' + e.uses.length + '</b><span>' + (e.uses.length === 1 ? 'volta' : 'volte') + '</span></div>' +
      '<div class="kpi"><b>' + (usualMin(e) ? usualMin(e) + "'" : '—') + '</b><span>' + (mn != null && mn !== mx ? 'da ' + mn + "' a " + mx + "'" : 'di solito') + '</span></div>' +
      '<div class="kpi"><b>' + (dates.length ? esc(fmtShort(dates[dates.length - 1])) : '—') + '</b><span>' + (dates.length > 1 ? 'prima ' + esc(fmtShort(dates[0])) : 'ultima volta') + '</span></div></div>';
    h += exStatsCard(e);
    var nomi = Object.keys(e.nomi);
    h += '<div class="card"><div class="card-h"><h3>' + (nomi.length > 1 ? 'Nomi che hai usato' : 'Nome') + '</h3><button class="btn small" data-act="exrename" data-k="' + esc(e.key) + '">Rinomina</button></div>' +
      '<div class="chips">' + nomi.map(function (n) {
        var own = Parser.exerciseKey(n), sep = own !== e.key && (db.esAlias || {})[own];
        return '<span class="chip static">' + esc(n) + ' <small>' + e.nomi[n] + '×</small>' + (sep ? '<button class="x" data-act="exsplit" data-k="' + esc(own) + '" aria-label="Separa">×</button>' : '') + '</span>';
      }).join('') + '</div>' +
      '<button class="btn block" style="margin-top:12px" data-act="exmerge" data-k="' + esc(e.key) + '">Unisci con un altro esercizio</button></div>';
    if ((e.disegni || []).length) {
      h += '<div class="card"><h3>Disegni</h3><div class="files">' + e.disegni.slice(0, 12).map(function (dg) {
        return '<button class="file" data-act="view" data-s="' + esc(dg.s) + '"><div class="ph"><img src="' + esc(N.url(dg.s)) + '" alt="" loading="lazy"></div></button>';
      }).join('') + '</div></div>';
    }
    var lt = (e.disegni || []).filter(function (dg) { return dg.l; });
    e.uses.forEach(function (u) {
      if (!u.b.lettura) return;
      var ph = (u.b.disegni || []).filter(function (dg) { return dg.f === 'foto'; })[0];
      lt.push({ l: u.b.lettura, s: ph ? ph.s : null, d: u.date });
    });
    if (lt.length) {
      h += '<div class="card"><h3>Lettura ' + (lt.length > 1 ? 'dei disegni' : 'del disegno') + '</h3>' + lt.slice(0, 6).map(function (dg, i) {
        return '<div class="lrow">' + (dg.s ? '<button class="lthumb" data-act="view" data-s="' + esc(dg.s) + '"><img src="' + esc(N.url(dg.s)) + '" alt=""></button>' : '') + '<div class="text">' + (dg.d ? '<b>' + esc(fmtShort(dg.d)) + '</b> · ' : '') + esc(dg.l) + '</div></div>';
      }).join('') + '<div class="hint">Letta in automatico: giocatori, palla, coni e coach sono affidabili; le frecce lette con poca sicurezza vengono solo contate.</div></div>';
    }
    if (e.desc) h += '<div class="card"><h3>Descrizione</h3><div class="text">' + esc(e.desc) + '</div></div>';
    if (vars.length) h += '<div class="card"><h3>Varianti usate</h3>' + vars.map(function (v) { return '<div class="var">' + esc(v) + '</div>'; }).join('') + '</div>';
    h += '<div class="card"><h3>Le tue note</h3><textarea class="exnote" data-k="' + esc(e.key) + '" placeholder="Cosa funziona, cosa cambiare, a che età proporlo…">' + esc((db.esNote || {})[e.key] || '') + '</textarea></div>';
    h += '<div class="card"><h3>Negli allenamenti</h3>' + e.uses.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).map(function (u) {
      var t = byId(u.id);
      var bl = t ? (t.blocchi || []) : [], pos = -1;
      bl.forEach(function (b, i) { if (pos < 0 && exKey(b.titolo) === e.key) pos = i; });
      var prev = pos > 0 ? bl[pos - 1].titolo : '', next = pos >= 0 && pos < bl.length - 1 ? bl[pos + 1].titolo : '';
      var ctx = (pos >= 0 ? 'esercizio ' + (pos + 1) + ' di ' + bl.length : '') + (prev ? ' · dopo «' + prev + '»' : '') + (next ? ' · prima di «' + next + '»' : '');
      return '<button class="rank" data-act="open" data-id="' + u.id + '"><div class="n">' + esc(fmtLong(u.date)) + '<div class="d">' + esc(t ? t.titolo : '') + '</div>' + (ctx ? '<div class="d">' + esc(ctx) + '</div>' : '') + '</div><div class="c" style="width:auto">' + (u.b.minuti ? u.b.minuti + "'" : '') + '</div></button>';
    }).join('') + '</div>';
    return h;
  };

  function num(x, dec) { return String(dec ? x.toFixed(dec) : Math.round(x)).replace('.', ','); }
  /** Statistiche di un esercizio: minuti, mesi, giorni, posizione in scaletta, voti, presenze, abbinamenti. */
  function exStatsCard(e) {
    var uses = e.uses.filter(function (u) { var t = byId(u.id); return t && u.date && !isFuture(t); });
    if (!uses.length) return '';
    var rows = [];
    var mins = uses.map(function (u) { return u.b.minuti || 0; }).filter(Boolean);
    var totMin = mins.reduce(function (a, b) { return a + b; }, 0);
    if (totMin) rows.push(['Minuti in totale', totMin + "'" + (mins.length > 1 ? ' · media ' + num(totMin / mins.length) + "'" : '')]);
    // quanto spesso
    var cur = season(today()), st = done().filter(function (t) { return t.date && season(t.date) === cur; });
    var inSeason = uses.filter(function (u) { return season(u.date) === cur; }).length;
    if (st.length && inSeason) rows.push(['Negli allenamenti della stagione', inSeason + ' su ' + st.length + ' (' + Math.round(inSeason / st.length * 100) + '%)']);
    var ds = uses.map(function (u) { return u.date; }).sort();
    if (ds.length > 1) {
      var gaps = 0; for (var i = 1; i < ds.length; i++) gaps += (d(ds[i]) - d(ds[i - 1])) / 864e5;
      rows.push(['Ogni quanto', 'in media ogni ' + num(gaps / (ds.length - 1)) + ' giorni']);
    }
    var since = Math.round((d(today()) - d(ds[ds.length - 1])) / 864e5);
    rows.push(['Ultima volta', since === 0 ? 'oggi' : since === 1 ? 'ieri' : since + ' giorni fa']);
    // giorni della settimana
    var GG = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'], wd = {};
    uses.forEach(function (u) { var g = GG[d(u.date).getDay()]; wd[g] = (wd[g] || 0) + 1; });
    rows.push(['Giorni', ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'].filter(function (g) { return wd[g]; }).map(function (g) { return g + ' ' + wd[g]; }).join(' · ')]);
    // posizione nella scaletta (attivazione e fine esclusi)
    var pos = { inizio: 0, 'a metà': 0, fine: 0 };
    uses.forEach(function (u) {
      var t = byId(u.id), bl = (t.blocchi || []).filter(function (b) { return isExercise(b.titolo); }), k = -1;
      bl.forEach(function (b, j) { if (k < 0 && exKey(b.titolo) === e.key) k = j; });
      if (k < 0 || bl.length < 2) return;
      var f = k / (bl.length - 1); pos[f < .34 ? 'inizio' : f > .66 ? 'fine' : 'a metà']++;
    });
    var posTxt = Object.keys(pos).filter(function (k) { return pos[k]; }).map(function (k) { return k + ' ' + pos[k]; }).join(' · ');
    if (posTxt) rows.push(['In scaletta', posTxt]);
    // voto e presenze degli allenamenti in cui c'è
    var vt = uses.map(function (u) { return byId(u.id).voto; }).filter(Boolean);
    if (vt.length) {
      var all = done().map(function (t) { return t.voto; }).filter(Boolean);
      var a1 = vt.reduce(function (a, b) { return a + b; }, 0) / vt.length, a2 = all.reduce(function (a, b) { return a + b; }, 0) / all.length;
      rows.push(['Voto degli allenamenti', num(a1, 1) + ' su ' + vt.length + (all.length > vt.length ? ' (media generale ' + num(a2, 1) + ')' : '')]);
    }
    var pr = uses.map(function (u) { return (byId(u.id).presenti || []).length; }).filter(Boolean);
    if (pr.length) rows.push(['Ragazzi presenti', 'in media ' + num(pr.reduce(function (a, b) { return a + b; }, 0) / pr.length, 1)]);
    // esercizi che fai più spesso insieme
    var co = {};
    uses.forEach(function (u) {
      var seen = {};
      (byId(u.id).blocchi || []).forEach(function (b) {
        if (!isExercise(b.titolo)) return; var k = exKey(b.titolo); if (!k || k === e.key || seen[k]) return; seen[k] = 1;
        if (!co[k]) co[k] = { n: 0, name: b.titolo }; co[k].n++;
      });
    });
    var coTop = Object.keys(co).map(function (k) { return { k: k, n: co[k].n, name: co[k].name }; }).filter(function (x) { return x.n > 1; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 3);
    var h = '<div class="card"><h3>Statistiche</h3>' + mini('Numeri', rows.map(function (r) { return '<div class="srow"><span>' + esc(r[0]) + '</span><b>' + esc(r[1]) + '</b></div>'; }).join(''));
    // volte per mese
    var ms = []; var m0 = monthKey(ds[0]), m1 = monthKey(today());
    for (var y = +m0.slice(0, 4), m = +m0.slice(5); (y + '-' + ('0' + m).slice(-2)) <= m1 && ms.length < 24; m++) { if (m > 12) { m = 1; y++; } ms.push(y + '-' + ('0' + m).slice(-2)); }
    ms = ms.slice(-10);
    if (ms.length > 1) {
      var cnt = ms.map(function (k) { return uses.filter(function (u) { return monthKey(u.date) === k; }).length; }), mx = Math.max.apply(null, cnt.concat([1]));
      h += mini('Volte per mese', '<div class="bars small">' + ms.map(function (k, i) {
        return '<div class="bar"><em>' + (cnt[i] || '') + '</em><i style="height:' + Math.round(cnt[i] / mx * 100) + '%"></i><small>' + MESI[+k.slice(5) - 1].slice(0, 3) + '</small></div>';
      }).join('') + '</div>');
    }
    if (coTop.length) h += mini('Spesso nello stesso allenamento con', coTop.map(function (x) {
      return '<button class="rank" data-act="exopen" data-k="' + esc(x.k) + '"><div class="n">' + esc(x.name) + '</div><div class="c" style="width:auto">' + x.n + ' volte</div></button>';
    }).join(''));
    return h + '</div>';
  }

  AFTER.esercizio = function () {
    view.onchange = function (ev) {
      var el = ev.target; if (!el.classList.contains('exnote')) return;
      db.esNote = db.esNote || {}; if (el.value.trim()) db.esNote[el.dataset.k] = el.value; else delete db.esNote[el.dataset.k];
      persist(); toast('Nota salvata');
    };
  };

  /** Giorni di allenamento (lun/mer/ven) della stagione senza scheda. */
  function missingDays() {
    var all = done().filter(function (t) { return t.date; });
    if (!all.length) return [];
    var cur = season(today());
    var first = all.map(function (t) { return t.date; }).filter(function (x) { return season(x) === cur; }).sort()[0];
    if (!first) return [];
    var have = {}; db.allenamenti.forEach(function (t) { have[t.date] = true; });
    var ign = {}; (db.ignorati || []).forEach(function (x) { ign[x] = true; });
    var out = [], c = first, end = addDays(today(), -1);
    while (c <= end) {
      if (Parser.weekdayDefaults(c) && !have[c] && !ign[c] && !gameOn(c)) out.push(c);
      c = addDays(c, 1);
    }
    return out.reverse();
  }

  VIEWS.stat = function () {
    var all = sorted().filter(function (t) { return !isFuture(t); });
    var h = '<div class="top"><h1>Statistiche</h1><div class="sub">Stagione ' + esc(season(today())) + '</div></div>';
    if (!all.length) return h + '<div class="empty"><p>Le statistiche compaiono quando ci sono allenamenti in archivio.</p></div>';
    var cur = season(today());
    var st = all.filter(function (t) { return t.date && season(t.date) === cur; });
    if (!st.length) st = all;
    var tot = st.reduce(function (s, t) { return s + (durata(t) || 0); }, 0);
    h += '<div class="kpis"><div class="kpi"><b>' + st.length + '</b><span>allenamenti</span></div><div class="kpi"><b>' + Math.round(tot / 60) + 'h</b><span>in palestra</span></div>' +
      '<div class="kpi"><b>' + (st.length ? Math.round(tot / st.length) : 0) + "'</b><span>durata media</span></div></div>";
    // per mese, settembre -> giugno
    var y0 = +cur.slice(0, 4), months = [];
    for (var i = 0; i < 10; i++) { var mm = (8 + i) % 12, yy = y0 + (8 + i >= 12 ? 1 : 0); months.push(yy + '-' + ('0' + (mm + 1)).slice(-2)); }
    var counts = months.map(function (k) { return st.filter(function (t) { return monthKey(t.date) === k; }).length; });
    var max = Math.max.apply(null, counts.concat([1]));
    h += '<div class="card"><h3>Allenamenti per mese</h3><div class="bars">' + months.map(function (k, i) {
      return '<div class="bar"><em>' + (counts[i] || '') + '</em><i style="height:' + Math.round(counts[i] / max * 100) + '%"></i><small>' + MESI[+k.slice(5) - 1].slice(0, 3) + '</small></div>';
    }).join('') + '</div></div>';
    // argomenti
    var tags = {};
    all.forEach(function (t) { (t.argomenti || []).forEach(function (g) { var k = Parser.exerciseKey(g) || g.toLowerCase(); if (!tags[k]) tags[k] = { name: g, n: 0, last: '' }; tags[k].n++; if (t.date > tags[k].last) tags[k].last = t.date; }); });
    var list = Object.keys(tags).map(function (k) { return tags[k]; });
    if (list.length) {
      var top = list.slice().sort(function (a, b) { return b.n - a.n || (a.last < b.last ? 1 : -1); });
      var tmax = top[0].n;
      h += '<div class="card"><h3>Argomenti più allenati</h3>' + top.slice(0, 12).map(function (g) {
        return '<button class="rank" data-act="tag" data-tag="' + esc(g.name) + '"><div class="n">' + esc(g.name) + '<div class="d">ultima volta ' + esc(fmtShort(g.last)) + '</div></div><div class="meter"><i style="width:' + Math.round(g.n / tmax * 100) + '%"></i></div><div class="c">' + g.n + '</div></button>';
      }).join('') + '</div>';
      var old = list.slice().sort(function (a, b) { return a.last < b.last ? -1 : 1; }).slice(0, 5);
      h += '<div class="card"><h3>Da più tempo non li fai</h3>' + old.map(function (g) {
        var days = Math.round((d(today()) - d(g.last)) / 864e5);
        return '<button class="rank" data-act="tag" data-tag="' + esc(g.name) + '"><div class="n">' + esc(g.name) + '<div class="d">' + esc(fmtShort(g.last)) + '</div></div><div class="c" style="width:auto">' + days + ' gg</div></button>';
      }).join('') + '</div>';
    }
    // esercizi: i più fatti, con i minuti
    var exs = exercises().map(function (e) {
      var us = e.uses.filter(function (u) { return u.date && season(u.date) === cur && !isFuture(byId(u.id) || {}); });
      return { e: e, n: us.length, min: us.reduce(function (a, u) { return a + (u.b.minuti || 0); }, 0) };
    }).filter(function (x) { return x.n; });
    if (exs.length) {
      var byN = exs.slice().sort(function (a, b) { return b.n - a.n || b.min - a.min; }), nmax = byN[0].n;
      h += '<div class="card"><h3>Esercizi più fatti</h3><p class="hint" style="margin-top:-4px">' + exs.length + ' esercizi diversi in stagione. Tocca per le statistiche dell\'esercizio.</p>' + byN.slice(0, 10).map(function (x) {
        return '<button class="rank" data-act="exopen" data-k="' + esc(x.e.key) + '"><div class="n">' + esc(x.e.name) + '<div class="d">' + (x.min ? x.min + "' in totale · " : '') + 'ultima ' + esc(fmtShort(x.e.last)) + '</div></div><div class="meter"><i style="width:' + Math.round(x.n / nmax * 100) + '%"></i></div><div class="c">' + x.n + '</div></button>';
      }).join('') + '</div>';
      var byMin = exs.filter(function (x) { return x.min; }).sort(function (a, b) { return b.min - a.min; });
      if (byMin.length) {
        var mmax = byMin[0].min;
        h += '<div class="card"><h3>Dove va il tempo</h3><p class="hint" style="margin-top:-4px">Minuti dedicati a ogni esercizio in stagione.</p>' + byMin.slice(0, 10).map(function (x) {
          return '<button class="rank" data-act="exopen" data-k="' + esc(x.e.key) + '"><div class="n">' + esc(x.e.name) + '<div class="d">' + x.n + (x.n === 1 ? ' volta' : ' volte') + '</div></div><div class="meter"><i style="width:' + Math.round(x.min / mmax * 100) + '%"></i></div><div class="c" style="width:44px">' + x.min + "'</div></button>";
        }).join('') + '</div>';
      }
    }
    var rated = st.filter(function (t) { return t.voto; });
    if (rated.length) {
      var avg = rated.reduce(function (a, t) { return a + t.voto; }, 0) / rated.length;
      h += '<div class="card"><h3>Com\'è andata</h3><div class="row" style="align-items:center">' + stars(Math.round(avg)) + '<span class="hint" style="margin:0 0 0 8px">media ' + String(avg.toFixed(1)).replace('.', ',') + ' su ' + rated.length + ' allenamenti votati</span></div></div>';
    }
    if (db.rosa.length) {
      var ar = attendance(st);
      h += '<div class="card"><div class="card-h"><h3>Presenze</h3><button class="btn small" data-act="presenze">Resoconto</button></div>' +
        (ar.withP.length ? '<p class="hint" style="margin-top:-4px">Media ' + num(ar.avg, 1) + ' ragazzi per allenamento, su ' + ar.withP.length + ' allenamenti segnati' + (ar.todo.length ? ' (' + ar.todo.length + ' da segnare)' : '') + '.</p>' +
          ar.rows.slice(0, 8).map(attRankHtml).join('') + (ar.rows.length > 8 ? '<button class="btn block" style="margin-top:8px" data-act="presenze">Vedi tutti i ' + ar.rows.length + '</button>' : '')
          : '<p class="hint" style="margin:0">Segna chi c\'era nella scheda di ogni allenamento (riquadro Presenze).</p>') + '</div>';
    }
    var gamesSeason = db.partite.filter(function (g) { return season(g.data) === cur && g.data <= today(); });
    if (gamesSeason.length) h += '<div class="card"><h3>Partite giocate</h3><p class="hint" style="margin:0">' + gamesSeason.length + ' partite in stagione · ' + (st.length / gamesSeason.length).toFixed(1).replace('.', ',') + ' allenamenti per partita</p></div>';
    var miss = missingDays();
    if (miss.length) {
      h += '<div class="card"><h3>Giorni senza scheda (' + miss.length + ')</h3><p class="hint" style="margin-top:-4px">Lunedì, mercoledì e venerdì della stagione senza allenamento in archivio. Se c\'era una partita o la palestra era chiusa, tocca «Non c\'era».</p>' +
        miss.slice(0, 15).map(function (x) {
          return '<div class="imp"><div class="main">' + esc(fmtLong(x)) + '</div><button class="btn small" data-act="ign" data-d="' + x + '">Non c\'era</button><button class="btn small primary" data-act="newon" data-d="' + x + '">Aggiungi</button></div>';
        }).join('') + (miss.length > 15 ? '<p class="hint">…e altri ' + (miss.length - 15) + '</p>' : '') + '</div>';
    }
    return h;
  };

  /* ---------- presenze ---------- */
  /** Resoconto presenze su una lista di allenamenti (passati). */
  function attendance(list) {
    var past = list.filter(function (t) { return t.date && !isFuture(t); }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var withP = past.filter(function (t) { return (t.presenti || []).length; });
    var todo = past.filter(function (t) { return !(t.presenti || []).length; });
    var rows = db.rosa.map(function (p) {
      var since = joinDate(p);
      var tot = withP.filter(function (t) { return t.date >= since; });
      var inT = tot.filter(function (t) { return t.presenti.indexOf(p.id) >= 0; });
      var mins = inT.reduce(function (a, t) { return a + (durata(t) || 0); }, 0);
      var streak = 0; for (var i = tot.length - 1; i >= 0 && tot[i].presenti.indexOf(p.id) >= 0; i--) streak++;
      var lastAbs = null; for (var k = tot.length - 1; k >= 0; k--) if (tot[k].presenti.indexOf(p.id) < 0) { lastAbs = tot[k].date; break; }
      return { p: p, n: inT.length, tot: tot.length, pct: tot.length ? inT.length / tot.length : 0, mins: mins, streak: streak, lastAbs: lastAbs };
    }).filter(function (r) { return r.tot && (!r.p.uscito || r.n); });
    rows.sort(function (a, b) { return b.pct - a.pct || b.n - a.n || a.p.nome.localeCompare(b.p.nome, 'it'); });
    var avg = withP.length ? withP.reduce(function (a, t) { return a + t.presenti.length; }, 0) / withP.length : 0;
    return { past: past, withP: withP, todo: todo, rows: rows, avg: avg };
  }
  function attRankHtml(r) {
    var ab = r.tot - r.n;
    return '<button class="rank" data-act="player" data-p="' + r.p.id + '"><div class="n">' + esc(playerName(r.p)) + (r.p.uscito ? ' <span class="hint">(uscito)</span>' : '') +
      '<div class="d">' + r.n + ' su ' + r.tot + (ab ? ' · ' + ab + (ab === 1 ? ' assenza' : ' assenze') : ' · sempre presente') + (r.mins ? ' · ' + fmtMin(r.mins) : '') + '</div></div>' +
      '<div class="meter' + (r.pct < .5 ? ' low' : '') + '"><i style="width:' + Math.round(r.pct * 100) + '%"></i></div><div class="c" style="width:44px">' + Math.round(r.pct * 100) + '%</div></button>';
  }
  /** Da quando contare un ragazzo: tutta la stagione, oppure (se scelto) dalla sua prima presenza, per chi è arrivato dopo. */
  function joinDate(p) {
    if (!p.daPrima) return '0000';
    var dd = '9999';
    db.allenamenti.forEach(function (t) { if (t.date && t.date < dd && (t.presenti || []).indexOf(p.id) >= 0) dd = t.date; });
    return dd === '9999' ? '0000' : dd;
  }
  function seasonTrainings(sea) { return db.allenamenti.filter(function (t) { return t.date && season(t.date) === sea; }); }

  VIEWS.presenze = function () {
    var cur = ui.pSeason || season(today());
    var seasons = []; db.allenamenti.forEach(function (t) { if (t.date && seasons.indexOf(season(t.date)) < 0) seasons.push(season(t.date)); });
    if (seasons.indexOf(cur) < 0) seasons.push(cur); seasons.sort().reverse();
    var ar = attendance(seasonTrainings(cur));
    var h = '<div class="top"><div class="top-row">' + BACK + '<h1>Presenze</h1></div><div class="sub">Chi si è allenato di più e chi di meno</div>' +
      (seasons.length > 1 ? '<div class="search"><select id="pseason" aria-label="Stagione">' + seasons.map(function (x) { return '<option' + (x === cur ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select></div>' : '') + '</div>';
    if (!db.rosa.length) return h + '<div class="empty"><h2>Nessun ragazzo in rosa</h2><p>Aggiungi i ragazzi per segnare le presenze a ogni allenamento.</p><button class="btn primary" data-act="rosa">Prepara la rosa</button></div>';
    h += '<div class="kpis"><div class="kpi"><b>' + ar.withP.length + '</b><span>allenamenti segnati</span></div><div class="kpi"><b>' + (ar.withP.length ? num(ar.avg, 1) : '—') + '</b><span>presenti in media</span></div>' +
      '<div class="kpi"><b>' + ar.todo.length + '</b><span>da segnare</span></div></div>';
    if (!ar.withP.length) return h + '<div class="empty"><p>Apri un allenamento e segna chi c\'era nel riquadro Presenze: qui compare il resoconto.</p></div>' + todoCard(ar);
    var ord = ui.pOrd || 'pct', rows = ar.rows.slice();
    if (ord === 'meno') rows.reverse();
    if (ord === 'ore') rows.sort(function (a, b) { return b.mins - a.mins; });
    if (ord === 'nome') rows.sort(function (a, b) { return (a.p.numero || 999) - (b.p.numero || 999) || a.p.nome.localeCompare(b.p.nome, 'it'); });
    h += '<div class="card"><div class="card-h"><h3>Classifica</h3><select id="pord" class="small-sel" aria-label="Ordine">' +
      [['pct', 'Più presenti'], ['meno', 'Meno presenti'], ['ore', 'Più ore'], ['nome', 'Per numero']].map(function (o) { return '<option value="' + o[0] + '"' + (ord === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>' +
      rows.map(attRankHtml).join('') + '<p class="hint">Tocca un nome per il suo dettaglio. Per chi è arrivato a stagione iniziata puoi contare le presenze dalla sua prima volta.</p></div>';
    // griglia: ultimi allenamenti
    var last = ar.withP.slice(-12), ps = rows.map(function (r) { return r.p; });
    h += '<div class="card"><h3>Ultimi ' + last.length + ' allenamenti</h3><div class="pgrid-wrap"><table class="pgrid"><thead><tr><th></th>' + last.map(function (t) {
      var x = d(t.date); return '<th><button data-act="open" data-id="' + t.id + '">' + x.getDate() + '<small>' + MESI[x.getMonth()].slice(0, 3) + '</small></button></th>';
    }).join('') + '</tr></thead><tbody>' + ps.map(function (p) {
      return '<tr><td class="pn">' + esc(p.numero ? '#' + p.numero + ' ' + p.nome.split(' ')[0] : p.nome.split(' ')[0]) + '</td>' + last.map(function (t) {
        var before = t.date < joinDate(p), on = t.presenti.indexOf(p.id) >= 0;
        return '<td>' + (before ? '' : on ? '<i class="pd on">✓</i>' : '<i class="pd off">✗</i>') + '</td>';
      }).join('') + '</tr>';
    }).join('') + '<tr class="tot"><td class="pn">Totale</td>' + last.map(function (t) { return '<td>' + t.presenti.length + '</td>'; }).join('') + '</tr></tbody></table></div></div>';
    return h + todoCard(ar);
  };
  function todoCard(ar) {
    if (!ar.todo.length) return '';
    return '<div class="card"><h3>Presenze da segnare (' + ar.todo.length + ')</h3>' + ar.todo.slice().reverse().slice(0, 20).map(function (t) {
      return '<button class="rank" data-act="open" data-id="' + t.id + '"><div class="n">' + esc(fmtLong(t.date)) + '<div class="d">' + esc(t.titolo || 'Allenamento') + '</div></div><div class="c" style="width:auto">›</div></button>';
    }).join('') + '</div>';
  }
  AFTER.presenze = function () {
    var o = document.getElementById('pord'), se = document.getElementById('pseason');
    if (o) o.addEventListener('change', function () { ui.pOrd = o.value; render(); });
    if (se) se.addEventListener('change', function () { ui.pSeason = se.value; render(); });
  };

  VIEWS.giocatore = function (p) {
    var pl = db.rosa.filter(function (x) { return x.id === p.id; })[0];
    if (!pl) return '<div class="top"><div class="top-row">' + BACK + '<h1>Non trovato</h1></div></div>';
    var cur = ui.pSeason || season(today());
    var ar = attendance(seasonTrainings(cur)), r = ar.rows.filter(function (x) { return x.p.id === pl.id; })[0];
    var h = '<div class="top"><div class="top-row">' + BACK + '<h1>' + esc(playerName(pl)) + '</h1></div><div class="sub">Stagione ' + esc(cur) + (pl.uscito ? ' · uscito dalla rosa' : '') + '</div></div>';
    if (!r) return h + '<div class="empty"><p>Nessuna presenza segnata in questa stagione.</p></div>';
    h += '<div class="kpis"><div class="kpi"><b>' + Math.round(r.pct * 100) + '%</b><span>' + r.n + ' su ' + r.tot + '</span></div><div class="kpi"><b>' + (r.mins ? fmtMin(r.mins) : '—') + '</b><span>allenate</span></div>' +
      '<div class="kpi"><b>' + r.streak + '</b><span>di fila ora</span></div></div>';
    var pos = ar.rows.indexOf(r) + 1;
    h += '<div class="card"><h3>In breve</h3>' + [
      ['Posizione', pos + '° su ' + ar.rows.length],
      ['Assenze', String(r.tot - r.n)],
      ['Ultima assenza', r.lastAbs ? fmtLong(r.lastAbs) : 'mai'],
      ['Contato dal', joinDate(pl) !== '0000' ? fmtLong(joinDate(pl)) : 'inizio stagione']
    ].map(function (x) { return '<div class="srow"><span>' + esc(x[0]) + '</span><b>' + esc(x[1]) + '</b></div>'; }).join('') +
      '<button class="btn block" style="margin-top:10px" data-act="pdaprima" data-p="' + pl.id + '">' + (pl.daPrima ? 'Conta tutta la stagione' : 'È arrivato dopo: conta dalla sua prima presenza') + '</button></div>';
    var since = joinDate(pl);
    var months = {};
    ar.withP.filter(function (t) { return t.date >= since; }).forEach(function (t) { var k = monthKey(t.date); (months[k] = months[k] || []).push(t); });
    h += '<div class="card"><h3>Allenamenti</h3>' + Object.keys(months).sort().reverse().map(function (k) {
      var ts = months[k], n = ts.filter(function (t) { return t.presenti.indexOf(pl.id) >= 0; }).length;
      return mini(monthLabel(k) + ' · ' + n + '/' + ts.length, ts.slice().reverse().map(function (t) {
        var on = t.presenti.indexOf(pl.id) >= 0;
        return '<button class="rank" data-act="open" data-id="' + t.id + '"><div class="n">' + esc(fmtLong(t.date)) + '<div class="d">' + esc(t.titolo || 'Allenamento') + '</div></div><div class="c" style="width:auto"><i class="pd ' + (on ? 'on">✓' : 'off">✗') + '</i></div></button>';
      }).join(''));
    }).join('') + '</div>';
    return h;
  };

  VIEWS.altro = function () {
    var n = db.allenamenti.length;
    var ng = db.partite.length;
    return '<div class="top"><h1>Impostazioni</h1><div class="sub">Versione ' + esc(N.version()) + '</div></div>' +
      (ui.update ? '<button class="banner new" data-act="getupdate">Nuova versione v' + ui.update.n + ': tocca per scaricarla →</button>' : '') +
      '<div class="card menu"><h3>Aspetto</h3><div class="seg" role="radiogroup" aria-label="Tema">' +
        [['auto', 'Automatico'], ['chiaro', 'Chiaro'], ['scuro', 'Scuro']].map(function (o) {
          return '<button role="radio" aria-checked="' + ((db.tema || 'auto') === o[0]) + '" class="' + ((db.tema || 'auto') === o[0] ? 'on' : '') + '" data-act="tema" data-v="' + o[0] + '">' + o[1] + '</button>';
        }).join('') + '</div><p class="hint" style="margin:8px 0 0">Automatico segue il tema del telefono.</p></div>' +
      '<div class="card menu"><h3>Lettura con Claude</h3><p>Per i fogli scritti a mano e i disegni: 1) copi la richiesta e si apre Claude, 2) alleghi le foto o i PDF di uno o più allenamenti e invii, 3) copi la risposta e la incolli qui. Gratis, col tuo abbonamento.</p>' +
        claudeBatches() +
        '<button class="btn block" data-act="askclaude">Copia solo la richiesta e apri Claude</button><button class="btn accent block" data-act="pasteclaude">Incolla la risposta di Claude</button></div>' +
      baCard() +
      '<div class="card menu"><h3>Rosa</h3><p>' + (activePlayers().length ? activePlayers().length + ' ragazzi. Servono per segnare le presenze.' : 'Aggiungi i ragazzi per segnare le presenze a ogni allenamento.') + '</p><button class="btn block" data-act="rosa">' + (db.rosa.length ? 'Modifica la rosa' : 'Prepara la rosa') + '</button>' + (db.rosa.length ? '<button class="btn block" style="margin-top:8px" data-act="presenze">Resoconto presenze</button>' : '') + '</div>' +
      '<div class="card menu"><h3>Partite</h3><p>' + (ng ? ng + ' partite Under 15 prese da Calendari Basket' + (db.partiteAgg ? ', aggiornate ' + esc(fmtShort(db.partiteAgg.slice(0, 10))) : '') + '. Nei giorni di partita l\'allenamento non conta come mancante.' : 'Prendo le partite Under 15 da Calendari Basket (serve internet).') + '</p><button class="btn block" data-act="syncgames">Aggiorna partite</button></div>' +
      '<div class="card menu"><h3>Importa</h3><p>PDF e foto dalla cartella di Drive. Puoi rifarlo quando vuoi: i file già presenti vengono saltati.</p><button class="btn accent block" data-act="import">Importa file</button></div>' +
      '<div class="card menu"><h3>Esporta</h3><p>Tutti gli allenamenti con la scaletta: il file .json servirà anche per Basket Archive, la tabella si apre con Excel o Fogli Google.</p>' +
      '<button class="btn block" data-act="expjson"' + (n ? '' : ' disabled') + '>Esporta tutto (.json)</button>' +
      '<button class="btn block" data-act="expcsv"' + (n ? '' : ' disabled') + '>Esporta tabella (.csv)</button></div>' +
      '<div class="card menu"><h3>Copia di sicurezza</h3>' + (n ? '<p class="' + (backupOld() ? 'warn' : 'hint') + '">' + (db.ultimoBackup ? 'Ultima copia: ' + esc(fmtLong(db.ultimoBackup.slice(0, 10))) : 'Non hai ancora fatto una copia.') + '</p>' : '') + '<p>Salva l\'archivio (per esempio su Drive) e ripristinalo se cambi telefono. Le foto e i PDF restano su Drive: dopo il ripristino reimportali e verranno ricollegati.</p>' +
      '<button class="btn block" data-act="backup"' + (n ? '' : ' disabled') + '>Salva copia</button><button class="btn block" data-act="restore">Ripristina copia</button></div>' +
      '<button class="btn block ghost" data-act="checkupd">Controlla aggiornamenti dell\'app</button>';
  };

  VIEWS.rosa = function () {
    var ps = db.rosa.slice().sort(function (a, b) { return (a.uscito ? 1 : 0) - (b.uscito ? 1 : 0) || (a.numero || 999) - (b.numero || 999) || a.nome.localeCompare(b.nome, 'it'); });
    return '<div class="top"><div class="top-row">' + BACK + '<h1>Rosa</h1></div><div class="sub">Restano solo su questo telefono</div></div>' +
      '<div class="card"><div class="addp"><input id="pnum" type="number" inputmode="numeric" placeholder="N°" aria-label="Numero di maglia"><input id="pname" type="text" placeholder="Nome e cognome" aria-label="Nome" autocomplete="off"><button class="btn accent" data-act="padd">Aggiungi</button></div>' +
      '<p class="hint">Puoi scriverne tanti di fila: premi Invio dopo ogni nome.</p></div>' +
      (ps.length ? '<div class="card">' + ps.map(function (p) {
        return '<div class="prow' + (p.uscito ? ' out' : '') + '"><input type="number" inputmode="numeric" data-pn="' + p.id + '" value="' + esc(p.numero || '') + '" aria-label="Numero"><input type="text" data-pt="' + p.id + '" value="' + esc(p.nome) + '" aria-label="Nome">' +
          '<button class="btn small" data-act="pout" data-p="' + p.id + '">' + (p.uscito ? 'Rientra' : 'Esce') + '</button></div>';
      }).join('') + '<p class="hint">«Esce» lo toglie dalle presenze future senza cancellare quelle passate.</p></div>' : '');
  };
  AFTER.rosa = function () {
    var name = document.getElementById('pname');
    name.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); ACT.padd(); } });
    view.onchange = function (e) {
      var el = e.target, id = el.dataset.pn || el.dataset.pt; if (!id) return;
      var p = db.rosa.filter(function (x) { return x.id === id; })[0]; if (!p) return;
      if (el.dataset.pn) p.numero = el.value ? +el.value : null; else if (el.value.trim()) p.nome = el.value.trim();
      persist();
    };
  };

  function backupOld() {
    if (db.allenamenti.length < 10) return false;
    if (!db.ultimoBackup) return true;
    return (d(today()) - d(db.ultimoBackup.slice(0, 10))) / 864e5 > 30;
  }

  /* ---------- visore foto e PDF ---------- */
  function openViewer(stored) {
    var f = null; db.allenamenti.forEach(function (t) { (t.allegati || []).forEach(function (a) { if (a.stored === stored) f = a; }); });
    if (!f && draft) (draft.allegati || []).forEach(function (a) { if (a.stored === stored) f = a; });
    var v = document.getElementById('viewer');
    v.innerHTML = '<div class="vbar"><button class="icon-btn" data-v="close" aria-label="Chiudi"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '<span class="vname">' + esc(f ? f.name : '') + '</span><button class="btn small" data-v="ext">Apri con…</button></div><div class="vbody"><div class="vzoom"></div></div>';
    v.hidden = false; v.classList.remove('zoom');
    var box = v.querySelector('.vzoom');
    if (f && isPdf(f)) {
      box.innerHTML = '<p class="hint" style="color:#fff;text-align:center">Carico il PDF…</p>';
      openPdf(stored).then(function (doc) {
        box.innerHTML = '';
        var chain = Promise.resolve();
        for (var p = 1; p <= doc.numPages; p++) (function (p) {
          chain = chain.then(function () { return doc.getPage(p); }).then(function (pg) {
            var c = document.createElement('canvas'); box.appendChild(c);
            var w = Math.min(window.innerWidth * (window.devicePixelRatio || 1) * 2, 2400);
            var v1 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: w / v1.width });
            c.width = vp.width; c.height = vp.height;
            return pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
          });
        })(p);
      }).catch(function () { box.innerHTML = '<p class="hint" style="color:#fff;text-align:center">Non riesco a mostrarlo: usa «Apri con…».</p>'; });
    } else {
      var u = N.url(stored);
      box.innerHTML = u ? '<img src="' + esc(u) + '" alt="">' : '<p class="hint" style="color:#fff">File non disponibile</p>';
    }
    var lastTap = 0;
    v.onclick = function (e) {
      var b = e.target.closest('[data-v]');
      if (b && b.dataset.v === 'close') { v.hidden = true; v.innerHTML = ''; return; }
      if (b && b.dataset.v === 'ext') { N.open(stored); return; }
      if (e.target.closest('.vzoom')) {
        var now = Date.now();
        if (now - lastTap < 320) {
          var body = v.querySelector('.vbody'), r = body.getBoundingClientRect();
          var fx = (e.clientX - r.left + body.scrollLeft) / body.scrollWidth, fy = (e.clientY - r.top + body.scrollTop) / body.scrollHeight;
          v.classList.toggle('zoom');
          if (v.classList.contains('zoom')) { body.scrollLeft = fx * body.scrollWidth - r.width / 2; body.scrollTop = fy * body.scrollHeight - r.height / 2; }
        }
        lastTap = now;
      }
    };
  }

  /* ---------- libreria esercizi nella modifica ---------- */
  function libSheet() {
    var all = exercises().sort(function (a, b) { return b.uses.length - a.uses.length; });
    var s = document.getElementById('sheet');
    function list(q) {
      q = (q || '').toLowerCase();
      return all.filter(function (e) { return !q || e.name.toLowerCase().indexOf(q) >= 0; }).slice(0, 60).map(function (e) {
        return '<button class="rank" data-lib="' + esc(e.key) + '"><div class="n">' + esc(e.name) + '<div class="d">' + e.uses.length + '× · ' + (e.last ? esc(fmtShort(e.last)) : 'in programma') + '</div></div><div class="c">+</div></button>';
      }).join('') || '<p class="hint">Nessun esercizio: arrivano dalle scalette degli allenamenti.</p>';
    }
    s.innerHTML = '<div class="panel tall"><h3>Aggiungi dalla libreria</h3><input type="search" class="sheet-q" placeholder="Cerca esercizio"><div class="lib">' + list('') + '</div>' +
      '<button class="btn block" data-s="no" style="margin-top:10px">Chiudi</button></div>';
    s.hidden = false;
    var qi = s.querySelector('.sheet-q');
    qi.oninput = function () { s.querySelector('.lib').innerHTML = list(qi.value); };
    s.onclick = function (e) {
      var b = e.target.closest('[data-lib],[data-s]');
      if (e.target === s || (b && b.dataset.s === 'no')) { s.hidden = true; return; }
      if (b && b.dataset.lib) {
        var ex = all.filter(function (x) { return x.key === b.dataset.lib; })[0];
        var src = ex.uses.slice().sort(function (a, c) { return a.date < c.date ? 1 : -1; })[0].b;
        draft.blocchi.push({ fase: '', minuti: src.minuti || null, titolo: ex.name, descrizione: ex.desc || src.descrizione || '', varianti: (src.varianti || []).slice() });
        s.hidden = true; render(); toast('Aggiunto: ' + ex.name);
        var last = view.querySelectorAll('.bedit'); if (last.length) last[last.length - 1].scrollIntoView({ block: 'center' });
      }
    };
  }

  /* ---------- esportazioni ---------- */
  function exportObj(withInternal) {
    return {
      formato: 'archivio-allenamenti', versione: 1, esportato: new Date().toISOString(), squadra: 'U15 Bulldogs',
      rosa: withInternal ? db.rosa : undefined, ignorati: withInternal ? (db.ignorati || []) : undefined,
      esercizi: withInternal ? { alias: db.esAlias || {}, nomi: db.esNomi || {}, distinti: db.esDistinti || [], argomenti: db.esCat || {}, note: db.esNote || {} } : undefined,
      allenamenti: sorted().reverse().map(function (t) {
        var o = {
          id: t.id, data: t.date, stagione: t.date ? season(t.date) : '', titolo: t.titolo, squadra: t.squadra, luogo: t.luogo,
          inizio: t.inizio, fine: t.fine, durata: durata(t) || null, atleti: t.atleti || '', obiettivo: t.obiettivo || '',
          argomenti: t.argomenti || [], note: t.note || '',
          scaletta: (t.blocchi || []).map(function (b, i) {
            return { ordine: i + 1, fase: b.fase || '', minuti: b.minuti || null, inizio: b.inizio || '', fine: b.fine || '', titolo: b.titolo || '', descrizione: b.descrizione || '', varianti: b.varianti || [] };
          }),
          file: (t.allegati || []).map(function (a) { return a.name; })
        };
        o.presenti = (t.presenti || []).length || null;
        if (withInternal) { o.allegati = t.allegati || []; o.fonte = t.fonte; o.creato = t.creato; o.modificato = t.modificato; o.voto = t.voto || null; o.elencoPresenti = t.presenti || []; o.daControllare = !!t.daControllare; }
        return o;
      })
    };
  }
  function csvCell(v) { v = String(v == null ? '' : v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function exportCsv() {
    var rows = [['data', 'giorno', 'titolo', 'luogo', 'inizio', 'fine', 'minuti', 'argomenti', 'esercizi', 'scaletta', 'note', 'file']];
    sorted().reverse().forEach(function (t) {
      rows.push([t.date, t.date ? GIORNI[d(t.date).getDay()] : '', t.titolo, t.luogo, t.inizio, t.fine, durata(t) || '', (t.argomenti || []).join(', '),
        (t.blocchi || []).length, (t.blocchi || []).map(function (b) { return (b.minuti ? b.minuti + "' " : '') + b.titolo; }).join(' | '), t.note || '',
        (t.allegati || []).map(function (a) { return a.name; }).join(' | ')]);
    });
    return '﻿' + rows.map(function (r) { return r.map(csvCell).join(';'); }).join('\r\n');
  }
  var savingKind = null;
  window.onFileSaved = function (ok) {
    if (ok && savingKind === 'backup') { db.ultimoBackup = new Date().toISOString(); persist(); if (stack[stack.length - 1].name === 'altro') render(); }
    savingKind = null;
    toast(ok ? 'File salvato' : 'Salvataggio annullato');
  };
  window.onBackupPicked = function (text) {
    var o; try { o = JSON.parse(text); } catch (e) { toast('Questo file non è una copia dell\'archivio'); return; }
    if (!o || o.formato !== 'archivio-allenamenti' || !o.allenamenti) { toast('Questo file non è una copia dell\'archivio'); return; }
    confirmSheet('Ripristinare la copia?', 'Aggiungo ' + o.allenamenti.length + ' allenamenti; quelli con lo stesso codice vengono sostituiti.', 'Ripristina', function () {
      o.allenamenti.forEach(function (x) {
        var t = { id: x.id || uid(), date: x.data, titolo: x.titolo, squadra: x.squadra || 'U15 Bulldogs', luogo: x.luogo, inizio: x.inizio, fine: x.fine, durata: x.durata,
          atleti: x.atleti, obiettivo: x.obiettivo, note: x.note, argomenti: x.argomenti || [],
          blocchi: (x.scaletta || []).map(function (b) { return { fase: b.fase, minuti: b.minuti, inizio: b.inizio, fine: b.fine, titolo: b.titolo, descrizione: b.descrizione, varianti: b.varianti || [] }; }),
          allegati: (x.allegati || []).filter(function (a) { return N.url(a.stored); }), fonte: x.fonte || 'copia', creato: x.creato, modificato: x.modificato,
          voto: x.voto || null, presenti: x.elencoPresenti || [], daControllare: x.daControllare || undefined };
        var i = db.allenamenti.findIndex(function (a) { return a.id === t.id; });
        if (i >= 0) db.allenamenti[i] = t; else db.allenamenti.push(t);
      });
      (o.rosa || []).forEach(function (p) { if (!db.rosa.some(function (q) { return q.id === p.id; })) db.rosa.push(p); });
      if (o.esercizi) {
        db.esAlias = Object.assign({}, o.esercizi.alias || {}, db.esAlias || {});
        db.esNomi = Object.assign({}, o.esercizi.nomi || {}, db.esNomi || {});
        db.esCat = Object.assign({}, o.esercizi.argomenti || {}, db.esCat || {});
        db.esNote = Object.assign({}, o.esercizi.note || {}, db.esNote || {});
        db.esDistinti = (db.esDistinti || []).concat((o.esercizi.distinti || []).filter(function (x) { return (db.esDistinti || []).indexOf(x) < 0; }));
      }
      (o.ignorati || []).forEach(function (x) { db.ignorati = db.ignorati || []; if (db.ignorati.indexOf(x) < 0) db.ignorati.push(x); });
      persist(); toast('Copia ripristinata'); tab('lista');
    });
  };

  /* ---------- file scelti dal telefono ---------- */
  var pickMode = null;
  window.onFilesPicked = function (list) {
    var mode = pickMode; pickMode = null;
    if (!list || !list.length) return;
    if (mode === 'attach' && draft) {
      list.forEach(function (f) { draft.allegati.push({ name: f.name, stored: f.stored, mime: f.mime, size: f.size, attivazione: Parser.parseFileName(f.name).isActivation }); });
      render(); return;
    }
    processPicked(list);
  };

  /* ---------- invio a Claude ---------- */
  var BATCH = 4;
  /** Allenamenti con foto o PDF non ancora letti da Claude, dal più vecchio. */
  function toRead() {
    return db.allenamenti.filter(function (t) { return !t.lettoClaude && (t.allegati || []).length; })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  }
  function claudeBatches() {
    var list = toRead(); if (!list.length) return '<p class="hint">Tutti gli allenamenti con foto o PDF sono già stati letti.</p>';
    var groups = [];
    for (var i = 0; i < list.length; i += BATCH) groups.push(list.slice(i, i + BATCH));
    return '<p><b>' + list.length + (list.length === 1 ? ' allenamento da leggere' : ' allenamenti da leggere') + '</b>, a gruppi di ' + BATCH + '. Per ogni gruppo: invia, poi incolla la risposta.</p>' +
      groups.map(function (g, k) {
        return '<button class="btn block" data-act="sendbatch" data-ids="' + g.map(function (t) { return t.id; }).join(',') + '">Invia gruppo ' + (k + 1) + ' · ' + esc(fmtShort(g[0].date)) + (g.length > 1 ? ' – ' + esc(fmtShort(g[g.length - 1].date)) : '') + '</button>';
      }).join('');
  }
  function sendTrainings(ts) {
    var files = [], names = [];
    ts.forEach(function (t) { (t.allegati || []).forEach(function (a) { files.push(a.stored); names.push(a.name + ' (allenamento del ' + t.date + ')'); }); });
    var text = ClaudeBridge.promptFor(ts.map(function (t) { return t.date; })) + '\n\nFile allegati:\n- ' + names.join('\n- ');
    N.shareClaude(files, text);
    toast('Si apre Claude con i file: invia, poi copia la risposta');
  }

  /* ---------- risposta di Claude ---------- */
  function pasteSheet() {
    var s = document.getElementById('sheet');
    s.innerHTML = '<div class="panel tall"><h3>Incolla la risposta di Claude</h3><p>Tieni premuto qui sotto e scegli Incolla.</p>' +
      '<textarea id="cl-txt" class="exnote" style="min-height:160px;flex:1" placeholder="```json {&quot;formato&quot;:&quot;lettura-allenamenti&quot;…"></textarea>' +
      '<div class="row" style="margin-top:10px"><button class="btn" data-s="no">Annulla</button><button class="btn accent" data-s="ok">Leggi</button></div></div>';
    s.hidden = false;
    s.onclick = function (ev) {
      var b = ev.target.closest('[data-s]');
      if (ev.target === s || (b && b.dataset.s === 'no')) { s.hidden = true; return; }
      if (!b) return;
      var list;
      try { list = ClaudeBridge.parse(document.getElementById('cl-txt').value); }
      catch (e) { toast('Non trovo la risposta di Claude: copia tutto il blocco json'); return; }
      reviewClaude(list);
    };
  }
  function reviewClaude(list) {
    var s = document.getElementById('sheet');
    list.forEach(function (x) { x.existing = x.date ? db.allenamenti.filter(function (t) { return t.date === x.date; })[0] : null; x.sel = !!x.date && (!x.solo || !!x.existing); });
    s.innerHTML = '<div class="panel tall"><h3>' + list.length + (list.length === 1 ? ' allenamento letto' : ' allenamenti letti') + '</h3><div class="lib">' + list.map(function (x, i) {
      var nr = x.blocchi.reduce(function (a, b) { return a + (b.riquadri || []).length; }, 0), ok = x.date && (!x.solo || x.existing);
      return '<label class="imp"><input type="checkbox" data-ci="' + i + '"' + (x.sel ? ' checked' : '') + (ok ? '' : ' disabled') + '><div class="main"><div><b>' + esc(x.date ? fmtShort(x.date) : 'senza data') + '</b> · ' + esc((x.existing && x.existing.titolo) || x.titolo || 'Allenamento') +
        (x.existing ? '<span class="badge merge">aggiorna</span>' : x.solo ? '<span class="badge">non trovato</span>' : '<span class="badge">nuovo</span>') + '</div><div class="hint">' +
        (x.solo ? nr + (nr === 1 ? ' disegno da ritagliare' : ' disegni da ritagliare') :
          x.blocchi.length + ' esercizi' + (x.blocchi.filter(function (b) { return b.lettura; }).length ? ', ' + x.blocchi.filter(function (b) { return b.lettura; }).length + ' disegni letti' : '') + (nr ? ', ' + nr + ' da ritagliare' : '')) + '</div></div></label>';
    }).join('') + '</div><div class="row" style="margin-top:10px"><button class="btn" data-s="no">Annulla</button><button class="btn accent" data-s="ok">Importa</button></div></div>';
    s.onchange = function (ev) { var el = ev.target; if (el.dataset.ci != null) list[+el.dataset.ci].sel = el.checked; };
    s.onclick = function (ev) {
      var b = ev.target.closest('[data-s]');
      if (ev.target === s || (b && b.dataset.s === 'no')) { s.hidden = true; s.onchange = null; return; }
      if (!b) return;
      var n = 0, u = 0, touched = [];
      list.forEach(function (x) {
        if (!x.sel || !x.date || (x.solo && !x.existing)) return;
        var t = x.existing;
        if (!t) {
          var def = Parser.weekdayDefaults(x.date) || {};
          t = { id: uid(), date: x.date, titolo: x.titolo || 'Allenamento', squadra: 'U15 Bulldogs', luogo: def.luogo || '', inizio: def.inizio || '', fine: def.fine || '',
            durata: x.durata || Parser.minutesBetween(def.inizio, def.fine), atleti: x.atleti, obiettivo: x.obiettivo, note: '', blocchi: [], argomenti: Parser.tagsFromTitle(x.titolo), allegati: [], fonte: 'claude', creato: new Date().toISOString() };
          db.allenamenti.push(t); n++;
        } else u++;
        mergeClaude(t, x);
        touched.push(t);
      });
      persist(); s.hidden = true; s.onchange = null;
      var msg = [n ? n + (n === 1 ? ' nuovo' : ' nuovi') : '', u ? u + (u === 1 ? ' aggiornato' : ' aggiornati') : ''].filter(Boolean).join(', ') || 'Niente importato';
      var todo = touched.filter(function (t) { return t.blocchi.some(function (b) { return (b.riquadri || []).length; }); });
      if (!todo.length) { toast(msg); render(); return; }
      toast(msg + ' · ritaglio i disegni…'); render();
      var tot = 0, miss = 0;
      todo.reduce(function (p, t) {
        return p.then(function () { return cropPhotos(t).then(function (r) { tot += r.ok; miss += r.miss; }); });
      }, Promise.resolve()).then(function () {
        persist();
        toast(tot + (tot === 1 ? ' disegno ritagliato' : ' disegni ritagliati') + (miss ? ' · ' + miss + ' non trovati' : ''));
        render();
      });
    };
  }
  /** Unisce la lettura di Claude a un allenamento: non cancella i disegni ritagliati dai PDF. */
  function mergeClaude(t, x) {
    if (!t.titolo || t.titolo === 'Allenamento') t.titolo = x.titolo || t.titolo;
    if (!t.durata && x.durata) t.durata = x.durata;
    if (!t.atleti && x.atleti) t.atleti = x.atleti;
    if (!t.obiettivo && x.obiettivo) t.obiettivo = x.obiettivo;
    if (x.solo) {
      // solo i ritagli dei disegni: testi e scaletta restano come sono
      x.blocchi.forEach(function (nb, i) {
        var b = findBlock(t, nb, i);
        if (b && (nb.riquadri || []).length) b.riquadri = nb.riquadri;
      });
      return;
    }
    var hasPdfBlocks = (t.blocchi || []).some(function (b) { return (b.disegni || []).some(function (dg) { return dg.f !== 'foto'; }); });
    if (hasPdfBlocks) {
      // tengo la scaletta letta dal PDF e aggiungo le letture dei disegni agli esercizi con lo stesso nome
      x.blocchi.forEach(function (nb) {
        var k = Parser.exerciseKey(nb.titolo);
        var b = t.blocchi.filter(function (ob) { return Parser.exerciseKey(ob.titolo) === k && !ob.lettura; })[0];
        if (b && nb.lettura) b.lettura = nb.lettura;
      });
    } else {
      // la nuova lettura sostituisce la scaletta: tolgo i ritagli dalle foto fatti prima
      (t.blocchi || []).forEach(function (b) { (b.disegni || []).forEach(function (dg) { if (dg.f === 'foto') N.del(dg.s); }); });
      t.blocchi = x.blocchi.map(function (b) { delete b.n; if (!(b.riquadri || []).length) delete b.riquadri; return b; });
    }
    if ((x.titolo || '') && !(t.argomenti || []).length) t.argomenti = Parser.tagsFromTitle(x.titolo);
    t.lettoClaude = true; delete t.daControllare; t.modificato = new Date().toISOString();
  }

  /** Esercizio di un allenamento che corrisponde a quello letto da Claude: stesso nome, altrimenti stessa posizione. */
  function findBlock(t, nb, i) {
    var k = Parser.exerciseKey(nb.titolo), bl = t.blocchi || [];
    var b = k ? bl.filter(function (ob) { return Parser.exerciseKey(ob.titolo) === k; })[0] : null;
    if (!b && nb.titolo) b = bl.filter(function (ob) { return (ob.titolo || '').trim().toLowerCase() === nb.titolo.trim().toLowerCase(); })[0];
    return b || null;
  }
  function normName(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, ''); }
  /** Foto dell'allenamento da cui ritagliare: quella indicata da Claude, altrimenti la scheda (non l'attivazione). */
  function pickPhoto(t, hint) {
    var imgs = (t.allegati || []).filter(function (a) { return !isPdf(a) && (/^image\//i.test(a.mime || '') || /\.(jpe?g|png|webp)$/i.test(a.name || '')); });
    if (!imgs.length) return null;
    var h = normName(hint);
    if (h) {
      var m = imgs.filter(function (a) { return normName(a.name).indexOf(h) >= 0; })[0];
      if (m) return m;
    }
    if (imgs.length === 1) return imgs[0];
    return imgs.filter(function (a) { return !/attivaz/.test(normName(a.name)); })[0] || imgs[0];
  }
  function loadImage(stored, name) {
    return new Promise(function (ok, ko) {
      var b = N.b64(stored); if (!b) { ko(new Error('vuoto')); return; }
      var mime = /\.png$/i.test(name || stored) ? 'image/png' : /\.webp$/i.test(name || stored) ? 'image/webp' : 'image/jpeg';
      var im = new Image(); im.onload = function () { ok(im); }; im.onerror = ko; im.src = 'data:' + mime + ';base64,' + b;
    });
  }
  /** Ritaglia dalle foto dei fogli a mano i disegni indicati da Claude e li collega agli esercizi. */
  function cropPhotos(t) {
    var cache = {}, res = { ok: 0, miss: 0 };
    return (t.blocchi || []).reduce(function (p, b) {
      var rq = b.riquadri || []; if (!rq.length) return p;
      return p.then(function () {
        // rifaccio i ritagli di questo esercizio
        b.disegni = (b.disegni || []).filter(function (dg) { if (dg.f === 'foto') { N.del(dg.s); return false; } return true; });
        return rq.reduce(function (p2, r) {
          return p2.then(function () {
            var a = pickPhoto(t, r.foto); if (!a) { res.miss++; return; }
            if (!cache[a.stored]) cache[a.stored] = loadImage(a.stored, a.name);
            return cache[a.stored].then(function (im) {
              var sx = im.naturalWidth * r.x / 100, sy = im.naturalHeight * r.y / 100, sw = im.naturalWidth * r.w / 100, sh = im.naturalHeight * r.h / 100;
              var W = 360, H = Math.max(40, Math.round(W * sh / sw));
              var c = document.createElement('canvas'); c.width = W; c.height = H;
              var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.imageSmoothingQuality = 'high';
              x.drawImage(im, sx, sy, sw, sh, 0, 0, W, H);
              var sig = Diagrams.signature(c);
              var stored = N.saveImg(c.toDataURL('image/jpeg', .85).split(',')[1]);
              if (!stored) { res.miss++; return; }
              (b.disegni = b.disegni || []).push({ s: stored, r: sig.r, g: sig.g, f: 'foto' });
              res.ok++;
            }, function () { res.miss++; });
          });
        }, Promise.resolve()).then(function () { delete b.riquadri; });
      });
    }, Promise.resolve()).then(function () { if (res.ok) t.modificato = new Date().toISOString(); return res; });
  }

  /** Chiede quale nome tenere dopo un'unione. */
  function chooseName(names, cb) {
    var s = document.getElementById('sheet');
    s.innerHTML = '<div class="panel"><h3>Quale nome tengo?</h3><p>Gli allenamenti restano come sono: cambia solo come l\'esercizio compare nella libreria.</p>' +
      names.map(function (n, i) { return '<button class="btn block" style="margin-bottom:8px;justify-content:flex-start" data-n="' + i + '">' + esc(n) + '</button>'; }).join('') +
      '<button class="btn block ghost" data-s="no">Annulla</button></div>';
    setTimeout(function () { s.hidden = false; }, 0);
    s.onclick = function (ev) {
      var b = ev.target.closest('[data-n],[data-s]');
      if (ev.target === s || (b && b.dataset.s === 'no')) { s.hidden = true; return; }
      if (b && b.dataset.n != null) { s.hidden = true; cb(names[+b.dataset.n]); }
    };
  }

  /* ---------- azioni ---------- */
  var ACT = {
    back: function () { back(); },
    'new': function () { draft = null; go('modifica', {}); },
    backupnow: function () { tab('altro'); },
    open: function (el) { go('dettaglio', { id: el.dataset.id }); },
    edit: function (el) { draft = null; go('modifica', { id: el.dataset.id }); },
    tag: function (el) { ui.q = el.dataset.tag; ui.mese = ''; tab('lista'); },
    file: function (el) { N.open(el.dataset.s); },
    view: function (el) { openViewer(el.dataset.s); },
    exopen: function (el) { if (el.dataset.k) go('esercizio', { k: el.dataset.k }); },
    rate: function (el) {
      var t = byId(stack[stack.length - 1].params.id); var v = +el.dataset.v;
      t.voto = t.voto === v ? null : v; t.modificato = new Date().toISOString(); persist(); N.tick();
      Array.prototype.forEach.call(view.querySelectorAll('.rate .star'), function (s, i) { s.classList.toggle('on', i < (t.voto || 0)); s.classList.toggle('pop', i === v - 1 && !!t.voto); });
      if (t.voto === 5) confetti();
    },
    drate: function (el) { var v = +el.dataset.v; draft.voto = draft.voto === v ? null : v; render(); N.tick(); },
    dup: function (el) {
      var src = byId(el.dataset.id), dt = nextTrainingDate(), def = Parser.weekdayDefaults(dt) || {};
      draft = clone(src);
      draft.id = null; draft._for = 'new'; draft.date = dt; draft.allegati = []; draft.voto = null; draft.note = ''; draft.atleti = ''; draft.presenti = []; delete draft.daControllare; draft.fonte = 'app';
      draft.luogo = def.luogo || draft.luogo; draft.inizio = def.inizio || draft.inizio; draft.fine = def.fine || draft.fine;
      draft.durata = Parser.minutesBetween(draft.inizio, draft.fine) || draft.durata;
      delete draft.creato; delete draft.modificato;
      go('modifica', {}); toast('Copia pronta: controlla data e scaletta');
    },
    newon: function (el) {
      var dt = el.dataset.d, def = Parser.weekdayDefaults(dt) || {};
      draft = { id: null, _for: 'new', date: dt, titolo: '', squadra: 'U15 Bulldogs', luogo: def.luogo || '', inizio: def.inizio || '', fine: def.fine || '', durata: Parser.minutesBetween(def.inizio, def.fine), atleti: '', obiettivo: '', note: '', blocchi: [], argomenti: [], allegati: [], fonte: 'app' };
      go('modifica', {});
    },
    ign: function (el) { db.ignorati = (db.ignorati || []).concat([el.dataset.d]); persist(); render(); toast('Nascosto'); },
    blib: function () { libSheet(); },
    analyze: function () { analyzeAll(); },
    askclaude: function (el) {
      N.copy(ClaudeBridge.promptFor(el.dataset.d ? [el.dataset.d] : []));
      toast('Richiesta copiata: in Claude allega il foglio, incolla e invia');
      setTimeout(N.openClaude, 900);
    },
    pasteclaude: function () { pasteSheet(); },
    sendclaude: function (el) { var t = byId(el.dataset.id); if (t) sendTrainings([t]); },
    sendbatch: function (el) { sendTrainings(el.dataset.ids.split(',').map(byId).filter(Boolean)); },
    ecat: function (el) { ui.ecat = el.dataset.c || ''; render(); N.tick(); },
    eba: function () { ui.eba = !ui.eba; render(); N.tick(); },
    excat: function (el) {
      var k = el.dataset.k, s = document.getElementById('sheet'), cur = (db.esCat || {})[k];
      s.innerHTML = '<div class="panel"><h3>Argomento dell\'esercizio</h3><p>Lo scelgo in automatico dal nome; qui puoi cambiarlo.</p><div class="chips">' +
        CATEGORIE.concat([CAT_ALTRO]).map(function (c) { return '<button class="chip' + (cur === c.id ? ' on' : '') + '" data-c="' + c.id + '">' + esc(c.n) + '</button>'; }).join('') +
        '</div><button class="btn block ghost" style="margin-top:10px" data-c="auto">Torna all\'automatico</button></div>';
      s.hidden = false;
      s.onclick = function (ev) {
        var b = ev.target.closest('[data-c]');
        if (ev.target === s) { s.hidden = true; return; }
        if (!b) return;
        db.esCat = db.esCat || {};
        if (b.dataset.c === 'auto') delete db.esCat[k]; else db.esCat[k] = b.dataset.c;
        persist(); s.hidden = true; render(); N.tick();
      };
    },
    dupno: function (el) { db.esDistinti = (db.esDistinti || []).concat([el.dataset.pair]); persist(); render(); toast('Restano separati'); },
    dupyes: function (el) {
      var d = ui.dups[+el.dataset.i]; if (!d) return;
      chooseName([d.a.name, d.b.name], function (name) {
        var keep = d.a.uses.length >= d.b.uses.length ? d.a : d.b, drop = keep === d.a ? d.b : d.a;
        mergeExercises(drop.key, keep.key, name); render(); toast('Uniti: ' + name); N.tick();
      });
    },
    exrename: function (el) {
      var k = el.dataset.k, e = exercises().filter(function (x) { return x.key === k; })[0];
      var s = document.getElementById('sheet');
      s.innerHTML = '<div class="panel"><h3>Rinomina esercizio</h3><p>Cambia solo il nome mostrato: le scalette restano come sono.</p><input class="sheet-q" id="rn" value="' + esc(e.name) + '">' +
        '<div class="row" style="margin-top:8px"><button class="btn" data-s="no">Annulla</button><button class="btn accent" data-s="ok">Salva</button></div></div>';
      s.hidden = false;
      s.onclick = function (ev) {
        var b = ev.target.closest('[data-s]');
        if (ev.target === s || (b && b.dataset.s === 'no')) { s.hidden = true; return; }
        if (b && b.dataset.s === 'ok') { var v = document.getElementById('rn').value.trim(); if (!v) return; db.esNomi = db.esNomi || {}; db.esNomi[k] = v; persist(); s.hidden = true; render(); }
      };
    },
    exsplit: function (el) {
      var k = el.dataset.k; if (db.esAlias) delete db.esAlias[k];
      db.esDistinti = (db.esDistinti || []).concat([[k, stack[stack.length - 1].params.k].sort().join('|')]);
      persist(); render(); toast('Separato');
    },
    exmerge: function (el) {
      var k = el.dataset.k, all = exercises(), me = all.filter(function (x) { return x.key === k; })[0];
      var others = all.filter(function (x) { return x.key !== k; }).map(function (x) {
        return { e: x, sim: Parser.similarity(Parser.exerciseKey(me.name), Parser.exerciseKey(x.name)) };
      }).sort(function (a, b) { return b.sim - a.sim || b.e.uses.length - a.e.uses.length; });
      var s = document.getElementById('sheet');
      function list(q) {
        q = (q || '').toLowerCase();
        return others.filter(function (o) { return !q || o.e.name.toLowerCase().indexOf(q) >= 0; }).slice(0, 60).map(function (o) {
          return '<button class="rank" data-m="' + esc(o.e.key) + '"><div class="n">' + esc(o.e.name) + '<div class="d">' + o.e.uses.length + '×' + (o.sim >= 0.6 ? ' · simile' : '') + '</div></div><div class="c">→</div></button>';
        }).join('') || '<p class="hint">Nessun altro esercizio.</p>';
      }
      s.innerHTML = '<div class="panel tall"><h3>Unisci «' + esc(me.name) + '» con…</h3><input type="search" class="sheet-q" placeholder="Cerca esercizio"><div class="lib">' + list('') + '</div><button class="btn block" data-s="no" style="margin-top:10px">Chiudi</button></div>';
      s.hidden = false;
      var qi = s.querySelector('.sheet-q'); qi.oninput = function () { s.querySelector('.lib').innerHTML = list(qi.value); };
      s.onclick = function (ev) {
        var b = ev.target.closest('[data-m],[data-s]');
        if (ev.target === s || (b && b.dataset.s === 'no')) { s.hidden = true; return; }
        if (b && b.dataset.m) {
          var other = all.filter(function (x) { return x.key === b.dataset.m; })[0];
          s.hidden = true;
          chooseName([other.name, me.name], function (name) {
            var keep = other.uses.length >= me.uses.length ? other : me, drop = keep === other ? me : other;
            mergeExercises(drop.key, keep.key, name);
            stack[stack.length - 1].params.k = keep.key; render(); toast('Uniti: ' + name); N.tick();
          });
        }
      };
    },
    rosa: function () { go('rosa', {}); },
    presenze: function () { go('presenze', {}); },
    player: function (el) { go('giocatore', { id: el.dataset.p }); },
    pdaprima: function (el) {
      var pl = db.rosa.filter(function (x) { return x.id === el.dataset.p; })[0]; if (!pl) return;
      pl.daPrima = !pl.daPrima; persist(); render();
      toast(pl.daPrima ? 'Contato dalla prima presenza' : 'Contato da inizio stagione');
    },
    padd: function () {
      var nm = document.getElementById('pname'), nu = document.getElementById('pnum');
      var name = (nm.value || '').trim(); if (!name) { nm.focus(); return; }
      db.rosa.push({ id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), nome: name, numero: nu.value ? +nu.value : null, dal: today() });
      persist(); render(); N.tick();
      var n2 = document.getElementById('pname'); n2.focus();
    },
    pout: function (el) { var p = db.rosa.filter(function (x) { return x.id === el.dataset.p; })[0]; p.uscito = !p.uscito; persist(); render(); },
    pres: function (el) {
      var t = byId(stack[stack.length - 1].params.id), id = el.dataset.p;
      t.presenti = t.presenti || [];
      var i = t.presenti.indexOf(id);
      if (i >= 0) t.presenti.splice(i, 1); else t.presenti.push(id);
      t.atleti = t.presenti.length ? String(t.presenti.length) : t.atleti;
      persist(); N.tick(); render();
    },
    allp: function () {
      var t = byId(stack[stack.length - 1].params.id), ps = activePlayers();
      t.presenti = (t.presenti || []).length === ps.length ? [] : ps.map(function (p) { return p.id; });
      t.atleti = t.presenti.length ? String(t.presenti.length) : '';
      persist(); render(); N.tick();
    },
    checked: function () { var t = byId(stack[stack.length - 1].params.id); delete t.daControllare; persist(); render(); toast('Segnata come controllata'); },
    syncgames: function () { syncGames(true); },
    tema: function (el) { db.tema = el.dataset.v; persist(); applyTheme(true); render(); N.tick(); },
    checkupd: function () { checkUpdate(true); },
    baconnect: function () {
      var u = (document.getElementById('ba-url') || {}).value || '', k = (document.getElementById('ba-key') || {}).value || '', dal = (document.getElementById('ba-dal') || {}).value || '';
      u = u.trim(); k = k.trim();
      if (!BALink.validUrl(u)) { toast('Indirizzo non valido: deve essere https://script.google.com/macros/s/…/exec'); return; }
      if (!k) { toast('Inserisci la chiave'); return; }
      BALink.setConfig({ url: u, chiave: k, dal: dal || mondayOf(today()) });
      syncBA(true);
    },
    basync: function () { syncBA(true); },
    badal: function () { var v = (document.getElementById('ba-dal') || {}).value; if (v) { BALink.setConfig({ dal: v }); toast('Prendo gli allenamenti dal ' + fmtShort(v)); syncBA(true); } },
    baoff: function () {
      confirmSheet('Scollegare Basket Archive?', 'Gli allenamenti già arrivati restano. Indirizzo e chiave vengono tolti da questo telefono.', 'Scollega', function () {
        BALink.setConfig({ url: '', chiave: '' }); db.baSync = null; persist(); render(); toast('Scollegato');
      });
    },
    getupdate: function () { if (ui.update) N.openUrl(ui.update.url); },
    reparse: function () {
      var files = draft.allegati.slice(), canOcr = N.canOcr();
      confirmSheet('Rileggere la scaletta?', 'La scaletta attuale viene sostituita con quella letta dai PDF' + (canOcr ? ' o, se non ci sono, dalle foto' : '') + '.', 'Rileggi', function () {
        toast('Leggo i file…');
        var chain = Promise.resolve(), blocks = [], hand = [];
        files.forEach(function (f) {
          chain = chain.then(function () {
            if (isPdf(f)) return pdfText(f.stored).then(function (tx) { f.testo = tx; blocks = blocks.concat(Parser.parsePdfText(tx).blocchi); }, function () {});
            if (!canOcr) return;
            return ocrText(f.stored).then(function (tx) { if (tx) { f.testo = tx; hand = hand.concat(Parser.parseHandText(tx).blocchi); } });
          });
        });
        chain.then(function () {
          var fromHand = !blocks.length && hand.length;
          if (fromHand) blocks = hand;
          if (!blocks.length) { toast('Non ho trovato una scaletta nei file'); return; }
          draft.blocchi = blocks; draft.allegati = files; draft.daControllare = !!fromHand; render(); toast(blocks.length + ' esercizi letti' + (fromHand ? ' dalle foto: controllali' : ''));
        });
      });
    },
    share: function () {
      var t = byId(stack[stack.length - 1].params.id); if (!t) return;
      var s = '🏀 ' + (t.titolo || 'Allenamento') + '\n' + fmtLong(t.date) + (t.inizio ? ', ' + t.inizio + (t.fine ? '–' + t.fine : '') : '') + (t.luogo ? ' · ' + t.luogo : '') + '\n';
      (t.blocchi || []).forEach(function (b) { s += '\n• ' + (b.minuti ? b.minuti + "' " : '') + b.titolo; });
      N.share(s);
    },
    del: function (el) {
      var t = byId(el.dataset.id);
      confirmSheet('Eliminare l\'allenamento?', '«' + (t.titolo || 'Allenamento') + '» del ' + fmtShort(t.date) + ' sparisce dall\'archivio, insieme alle copie dei file salvate nell\'app. I file su Drive restano.', 'Elimina', function () {
        (t.allegati || []).forEach(function (a) { N.del(a.stored); });
        (t.blocchi || []).forEach(function (b) { (b.disegni || []).forEach(function (dg) { N.del(dg.s); }); });
        db.allenamenti = db.allenamenti.filter(function (x) { return x.id !== t.id; });
        persist(); toast('Allenamento eliminato'); tab('lista');
      });
    },
    badd: function () { draft.blocchi.push({ minuti: null, titolo: '', descrizione: '', varianti: [], fase: '' }); render(); var b = view.querySelectorAll('[data-bk=titolo]'); if (b.length) b[b.length - 1].focus(); },
    bdel: function (el) { draft.blocchi.splice(+el.dataset.i, 1); render(); },
    bup: function (el) { var i = +el.dataset.i; if (i > 0) { var x = draft.blocchi.splice(i, 1)[0]; draft.blocchi.splice(i - 1, 0, x); render(); } },
    aadd: function () { pickMode = 'attach'; N.pickFiles(); },
    adel: function (el) { draft.allegati.splice(+el.dataset.i, 1); render(); },
    save: function () {
      if (!draft.date) { toast('Metti la data'); return; }
      var t = clone(draft); delete t._for;
      if (!t.titolo) t.titolo = (t.argomenti || []).join(' + ') || 'Allenamento';
      if (!t.argomenti.length) t.argomenti = Parser.tagsFromTitle(t.titolo);
      t.modificato = new Date().toISOString();
      if (t.ba) t.baModificato = true; // modificato a mano: la sincronizzazione non lo sovrascrive più
      if (t.id) {
        var old = byId(t.id);
        (old.allegati || []).forEach(function (a) { if (!t.allegati.some(function (b) { return b.stored === a.stored; })) N.del(a.stored); });
        db.allenamenti[db.allenamenti.indexOf(old)] = t;
      } else { t.id = uid(); t.creato = t.modificato; db.allenamenti.push(t); }
      persist(); draft = null; toast('Salvato');
      stack = [{ name: 'lista', params: {} }, { name: 'dettaglio', params: { id: t.id } }]; ui.tab = 'lista'; render(); window.scrollTo(0, 0);
    },
    'import': function () { imp = null; go('importa', {}); },
    pick: function () { pickMode = 'import'; N.pickFiles(); },
    impok: function () { applyImport(); },
    expjson: function () { N.saveFile('archivio-allenamenti-' + today() + '.json', 'application/json', JSON.stringify(exportObj(false), null, 2)); },
    expcsv: function () { N.saveFile('allenamenti-' + today() + '.csv', 'text/csv', exportCsv()); },
    backup: function () { savingKind = 'backup'; N.saveFile('copia-archivio-allenamenti-' + today() + '.json', 'application/json', JSON.stringify(exportObj(true), null, 2)); },
    restore: function () { N.pickBackup(); }
  };
  view.addEventListener('click', function (e) {
    var ca = e.target.closest('.collall'); if (ca) { setAll(ca.dataset.view, ca.dataset.mode === 'close'); return; }
    var mh = e.target.closest('.mini.coll .mini-h'); if (mh) { toggleSection(mh.closest('.mini')); return; }
    var hr = e.target.closest('.hero.coll .hero-top'); if (hr) { toggleSection(hr.closest('.hero')); return; }
    var hd = e.target.closest('.card.coll > h3, .card.coll > .card-h > h3, .month.coll');
    if (hd) { toggleSection(hd.classList.contains('month') ? hd : hd.closest('.card')); return; }
    var el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
    var fn = ACT[el.dataset.act]; if (fn) fn(el);
  });

  /* ---------- partite da Calendari Basket ---------- */
  var GAMES_URL = 'https://raw.githubusercontent.com/tankizzu/Basket-Calendar/main/app/src/main/assets/www/data.js';
  /* ---------- collegamento con Basket Archive ---------- */
  var baRunning = false;
  function mondayOf(iso) { var x = d(iso), g = (x.getDay() + 6) % 7; x.setDate(x.getDate() - g); return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }
  function addDays(iso, n) { var x = d(iso); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }
  /** Giorno dell'allenamento: quello in cui l'hai creato, se è un giorno di allenamento, altrimenti il successivo. */
  function baTrainingDay(iso) { for (var i = 0; i < 7; i++) { var x = addDays(iso, i); if (Parser.weekdayDefaults(x)) return x; } return iso; }
  function baPost(url, body, cb) { var id = 'b' + Math.random().toString(36).slice(2); waitFor(id).then(function (t) { cb(t != null, t || ''); }); N.post(url, body, id); }
  function baImage(driveId) { var id = 'i' + Math.random().toString(36).slice(2); var p = waitFor(id); N.fetchImage(BALink.thumbUrl(driveId), id); return p; }

  function syncBA(manual) {
    if (!BALink.ready()) { if (manual) toast('Collega prima Basket Archive'); return Promise.resolve(); }
    if (baRunning) { if (manual) toast('Sincronizzazione già in corso'); return Promise.resolve(); }
    // in automatico al massimo ogni 20 minuti
    if (!manual && db.baSync && Date.now() - new Date(db.baSync).getTime() < 20 * 60000) return Promise.resolve();
    baRunning = true; if (manual) toast('Controllo Basket Archive…');
    var dal = BALink.config().dal || mondayOf(today()), res = { nuovi: 0, agg: 0, legati: 0, tuoi: 0, img: 0, imgKo: 0 }, newOnes = [];
    return Promise.all([BALink.call(baPost, 'getExercises', ['allenamenti']), BALink.call(baPost, 'getExercises', ['esercizi'])]).then(function (r) {
      var trs = Array.isArray(r[0]) ? r[0] : [], exOf = BALink.exIndex(Array.isArray(r[1]) ? r[1] : []);
      trs.forEach(function (rec) {
        if (!rec || rec.ID == null) return;
        var day = BALink.recordDate(rec); if (!day || day < dal) return;
        var c = BALink.convert(rec, exOf), id = String(rec.ID);
        var t = db.allenamenti.filter(function (x) { return x.ba === id; })[0];
        if (t) {
          if (t.baFirma === c.firma) return;
          if (t.baModificato) { res.tuoi++; return; }
          baApply(t, c); res.agg++; newOnes.push(t); return;
        }
        var date = baTrainingDay(day);
        // allenamento già presente quel giorno (es. il PDF importato a mano): lo collego invece di duplicarlo
        var same = db.allenamenti.filter(function (x) { return x.date === date && !x.ba; })[0];
        if (same) {
          same.ba = id; same.baFirma = c.firma; res.legati++;
          if (!(same.blocchi || []).length) { baApply(same, c); newOnes.push(same); }
          return;
        }
        var def = Parser.weekdayDefaults(date) || {};
        t = { id: uid(), date: date, titolo: c.titolo, squadra: 'U15 Bulldogs', luogo: def.luogo || '', inizio: def.inizio || '', fine: def.fine || '',
          durata: c.durata || Parser.minutesBetween(def.inizio, def.fine), atleti: '', obiettivo: '', note: '', blocchi: [], argomenti: [], allegati: [],
          fonte: 'basket-archive', ba: id, creato: new Date().toISOString() };
        baApply(t, c);
        db.allenamenti.push(t); res.nuovi++; newOnes.push(t);
      });
      db.baSync = new Date().toISOString(); persist();
      if (res.nuovi || res.agg || res.legati) render();
      // miniature dei disegni, una alla volta (servono internet; se Drive non le dà, si va avanti senza)
      return newOnes.reduce(function (p, t) {
        return p.then(function () { return baImages(t, res); });
      }, Promise.resolve());
    }).then(function () {
      baRunning = false; persist();
      var msg = [res.nuovi ? res.nuovi + (res.nuovi === 1 ? ' allenamento nuovo' : ' allenamenti nuovi') : '', res.agg ? res.agg + ' aggiornati' : '',
        res.legati ? res.legati + ' collegati a quelli già presenti' : ''].filter(Boolean).join(', ');
      if (msg) toast('Basket Archive: ' + msg + (res.imgKo && !res.img ? ' (disegni non disponibili)' : ''));
      else if (manual) toast('Basket Archive: niente di nuovo' + (res.tuoi ? ' (' + res.tuoi + ' che hai modificato qui restano come sono)' : ''));
      if (res.nuovi || res.agg || res.img || manual) render();
    }, function (e) {
      baRunning = false;
      if (manual) toast(e && e.message ? e.message : 'Basket Archive non risponde');
    });
  }
  function baApply(t, c) {
    // tolgo le miniature arrivate prima da Basket Archive
    (t.blocchi || []).forEach(function (b) { (b.disegni || []).forEach(function (dg) { if (dg.f === 'ba') N.del(dg.s); }); });
    t.titolo = c.titolo; t.obiettivo = c.obiettivo; if (c.durata) t.durata = c.durata;
    t.blocchi = c.blocchi.map(function (b) { var x = clone(b); return x; });
    var tags = Parser.tagsFromTitle(c.titolo);
    c.fondamentali.forEach(function (f) { if (tags.indexOf(f) < 0) tags.push(f); });
    t.argomenti = tags.slice(0, 6);
    t.baFirma = c.firma; t.baAgg = new Date().toISOString(); t.modificato = t.baAgg;
  }
  function baImages(t, res) {
    return (t.blocchi || []).reduce(function (p, b) {
      var ids = b._img || [];
      return ids.reduce(function (p2, did) {
        return p2.then(function () {
          return baImage(did).then(function (stored) {
            if (!stored) { res.imgKo++; return; }
            return loadImage(stored, stored).then(function (im) {
              var W = 360, H = Math.max(40, Math.round(W * im.naturalHeight / im.naturalWidth));
              var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
              var x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(im, 0, 0, W, H);
              var sig = Diagrams.signature(cv), small = N.saveImg(cv.toDataURL('image/jpeg', .85).split(',')[1]);
              var dg = { s: small || stored, r: sig.r, g: sig.g, f: 'ba' };
              // lettura automatica del disegno (giocatori, palla, coni, frecce sicure)
              if (window.DiagramRead) {
                try {
                  var W2 = 680, c2 = document.createElement('canvas'); c2.width = W2; c2.height = Math.round(W2 * im.naturalHeight / im.naturalWidth);
                  var x2 = c2.getContext('2d'); x2.fillStyle = '#fff'; x2.fillRect(0, 0, c2.width, c2.height); x2.drawImage(im, 0, 0, c2.width, c2.height);
                  var rd = DiagramRead.read(c2); if (rd && rd.testo) dg.l = rd.testo;
                } catch (e) { /* lettura non riuscita: resta la miniatura */ }
              }
              if (small) N.del(stored);
              (b.disegni = b.disegni || []).push(dg); res.img++;
            }, function () { N.del(stored); res.imgKo++; });
          });
        });
      }, p).then(function () { delete b._img; });
    }, Promise.resolve()).then(function () {
      (t.blocchi || []).forEach(function (b) { delete b._img; delete b._fond; });
    });
  }
  function baCard() {
    var c = BALink.config(), on = BALink.ready(), n = db.allenamenti.filter(function (t) { return t.ba; }).length;
    if (!on) return '<div class="card menu"><h3>Basket Archive</h3><p>Gli allenamenti che crei in Basket Archive arrivano qui da soli. Serve il «ponte» di Basket Archive: lo stesso indirizzo e la stessa chiave che usi per collegare l\'app di Basket Archive.</p>' +
      '<label class="lbl" for="ba-url">Indirizzo del ponte</label><input id="ba-url" type="url" inputmode="url" autocomplete="off" placeholder="https://script.google.com/macros/s/…/exec" value="' + esc(c.url) + '">' +
      '<label class="lbl" for="ba-key">Chiave</label><input id="ba-key" type="password" autocomplete="off" placeholder="Chiave del ponte">' +
      '<label class="lbl" for="ba-dal">Prendi gli allenamenti creati dal</label><input id="ba-dal" type="date" value="' + esc(c.dal || mondayOf(today())) + '">' +
      '<button class="btn accent block" style="margin-top:12px" data-act="baconnect">Collega e prendi gli allenamenti</button>' +
      '<p class="hint">Indirizzo e chiave restano solo su questo telefono, non vanno nelle copie di sicurezza. L\'Archivio legge soltanto: in Basket Archive non cambia nulla.</p></div>';
    return '<div class="card menu"><h3>Basket Archive <span class="count">' + n + '</span></h3><p>Collegato. ' + (db.baSync ? 'Ultimo controllo ' + esc(fmtShort(db.baSync.slice(0, 10))) + ' alle ' + esc(db.baSync.slice(11, 16).replace(/^(\d\d):/, function (m, h) { return (+h) + ':'; })) + '. ' : '') +
      'Controllo da solo all\'apertura dell\'app. Ogni allenamento va nel giorno in cui l\'hai creato (o nel primo giorno di allenamento dopo): se la data è diversa cambiala con Modifica.</p>' +
      '<label class="lbl" for="ba-dal">Allenamenti creati dal</label><div class="row2"><input id="ba-dal" type="date" value="' + esc(c.dal || mondayOf(today())) + '"><button class="btn small" data-act="badal">Applica</button></div>' +
      '<button class="btn accent block" style="margin-top:10px" data-act="basync">Sincronizza ora</button><button class="btn block" style="margin-top:8px" data-act="baoff">Scollega</button></div>';
  }

  function syncGames(manual) {
    if (!manual && db.partiteAgg && Date.now() - Date.parse(db.partiteAgg) < 6 * 3600e3) return;
    if (manual) toast('Aggiorno le partite…');
    getText(GAMES_URL + '?t=' + Date.now()).then(function (text) {
      if (!text) { if (manual) toast('Senza internet non posso aggiornarle'); return; }
      var json; try { json = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch (e) { if (manual) toast('Dati partite non leggibili'); return; }
      db.partite = (json.partite || []).filter(function (g) { return g.team === 'bd-u15' && g.stato !== 'annullata' && g.data; }).map(function (g) {
        var home = g.casa !== false;
        return { data: g.data, ora: g.ora || '', casa: home, avversario: home ? g.squadraOspite : g.squadraCasa, sede: g.sede || '' };
      });
      db.partiteAgg = new Date().toISOString(); persist();
      if (manual) toast(db.partite.length + ' partite aggiornate');
      var cur = stack[stack.length - 1].name;
      if (cur === 'lista' || cur === 'stat' || cur === 'altro') render();
    });
  }
  /* ---------- nuova versione dell'app ---------- */
  function checkUpdate(manual) {
    var code = N.code();
    if (!code) { if (manual) toast('Controllo possibile solo nell\'app installata'); return; }
    getText('https://api.github.com/repos/tankizzu/-Archivio-allenamenti/releases/latest').then(function (text) {
      if (!text) { if (manual) toast('Senza internet non posso controllare'); return; }
      try {
        var r = JSON.parse(text), n = parseInt(String(r.tag_name).replace(/\D/g, ''), 10);
        var asset = (r.assets || []).filter(function (x) { return /\.apk$/.test(x.name); })[0];
        if (n > code && asset) { ui.update = { n: n, url: asset.browser_download_url }; render(); }
        else if (manual) toast('Hai già l\'ultima versione');
      } catch (e) { if (manual) toast('Controllo non riuscito'); }
    });
  }
  /* ---------- tema chiaro / scuro ---------- */
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function applyTheme(animate) {
    var pref = db.tema || 'auto';
    var dark = pref === 'scuro' || (pref === 'auto' && !!(mq && mq.matches));
    var root = document.documentElement;
    if (animate) { root.classList.add('fade'); setTimeout(function () { root.classList.remove('fade'); }, 350); }
    root.classList.toggle('dark', dark);
    N.bars(dark ? '#0F1115' : '#F3F4F6', dark);
  }
  if (mq && mq.addEventListener) mq.addEventListener('change', function () { applyTheme(true); });
  applyTheme(false);

  stack = [{ name: 'lista', params: {} }];
  render();
  setTimeout(function () { syncGames(false); checkUpdate(false); syncBA(false); }, 800);
  // pallone che rimbalza all'apertura
  (function () {
    var sp = document.getElementById('splash'); if (!sp) return;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(function () { sp.classList.add('out'); setTimeout(function () { sp.remove(); }, 400); }, reduce || !A ? 50 : 850);
  })();
})();
