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
    version: function () { return A.appVersion(); }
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
    version: function () { return 'anteprima' ; }
  };
  function browserPick(accept, multiple, cb) {
    var i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple;
    i.onchange = function () { cb(Array.prototype.slice.call(i.files)); }; i.click();
  }

  /* ---------- dati ---------- */
  var db = { versione: 1, allenamenti: [] };
  try { var raw = N.load(); if (raw) db = JSON.parse(raw); } catch (e) { db = { versione: 1, allenamenti: [] }; }
  if (!db.allenamenti) db.allenamenti = [];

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
        contents.forEach(function (c) {
          var prevY = null, eol = true;
          c.items.forEach(function (it) {
            var y = it.transform ? it.transform[5] : null;
            if (!eol && prevY !== null && y !== null && Math.abs(y - prevY) > 2) out += '\n';
            out += it.str;
            eol = !!it.hasEOL;
            if (eol) out += '\n';
            if (it.str) prevY = y;
          });
          out += '\n';
        });
        return out;
      });
    });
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

  function go(name, params) { stack.push({ name: name, params: params || {} }); render(); window.scrollTo(0, 0); }
  function back() { if (stack.length > 1) { stack.pop(); render(); return true; } return false; }
  function tab(name) { ui.tab = name; stack = [{ name: name, params: {} }]; render(); window.scrollTo(0, 0); }
  window.onBack = function () { if (!document.getElementById('sheet').hidden) { document.getElementById('sheet').hidden = true; return true; } return back(); };

  document.getElementById('tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (b) tab(b.dataset.tab);
  });

  function render() {
    var cur = stack[stack.length - 1];
    document.body.classList.toggle('sub', stack.length > 1);
    Array.prototype.forEach.call(document.querySelectorAll('#tabs button'), function (b) { b.classList.toggle('on', b.dataset.tab === ui.tab); });
    view.oninput = view.onchange = null;
    view.innerHTML = VIEWS[cur.name](cur.params);
    if (AFTER[cur.name]) AFTER[cur.name](cur.params);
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
    var head = '<div class="top"><h1>Allenamenti</h1><div class="sub">U15 Bulldogs · ' + all.length + ' in archivio</div>' +
      (all.length ? '<div class="search"><input type="search" id="q" placeholder="Cerca esercizio o argomento" value="' + esc(ui.q) + '">' +
      '<select id="mese" aria-label="Mese"><option value="">Tutti i mesi</option>' +
      months.map(function (k) { return '<option value="' + k + '"' + (ui.mese === k ? ' selected' : '') + '>' + esc(monthLabel(k)) + '</option>'; }).join('') +
      '</select></div>' : '') + '</div>';
    if (!all.length) {
      return head + '<div class="empty"><h2>Ancora nessun allenamento</h2><p>Importa i PDF e le foto dei fogli dalla cartella di Drive, oppure scrivine uno nuovo.</p>' +
        '<div class="row" style="max-width:420px;margin:20px auto 0"><button class="btn accent" data-act="import">Importa file</button><button class="btn" data-act="new">Nuovo</button></div></div>';
    }
    var html = head, last = null;
    if (!list.length) html += '<div class="empty"><p>Nessun allenamento trovato.</p></div>';
    list.forEach(function (t) {
      var k = monthKey(t.date);
      if (k !== last) {
        var n = list.filter(function (x) { return monthKey(x.date) === k; }).length;
        html += '<div class="month"><span>' + esc(monthLabel(k)) + '</span><span>' + n + '</span></div>'; last = k;
      }
      var x = d(t.date);
      var meta = [t.luogo, fmtMin(durata(t)), (t.blocchi || []).length ? t.blocchi.length + ' esercizi' : ''].filter(Boolean).join(' · ');
      html += '<button class="item" data-act="open" data-id="' + t.id + '"><div class="day"><b>' + (t.date ? x.getDate() : '?') + '</b><span>' + (t.date ? GG[x.getDay()] : '') + '</span></div>' +
        '<div class="main"><div class="t">' + esc(t.titolo || 'Allenamento') + '</div><div class="m">' + esc(meta) + '</div>' +
        ((t.argomenti || []).length ? '<div class="tags">' + t.argomenti.map(function (g) { return '<span class="tag">' + esc(g) + '</span>'; }).join('') + '</div>' : '') +
        '</div></button>';
    });
    return html + '<button class="fab" data-act="new">+ Nuovo</button>';
  };
  AFTER.lista = function () {
    var q = document.getElementById('q'), m = document.getElementById('mese');
    if (q) q.addEventListener('input', function () { ui.q = q.value; var pos = q.selectionStart; render(); var q2 = document.getElementById('q'); q2.focus(); q2.setSelectionRange(pos, pos); });
    if (m) m.addEventListener('change', function () { ui.mese = m.value; render(); });
  };

  VIEWS.dettaglio = function (p) {
    var t = byId(p.id); if (!t) return '<div class="top"><div class="top-row">' + BACK + '<h1>Non trovato</h1></div></div>';
    var info = [['Data', fmtLong(t.date)], ['Orario', t.inizio ? t.inizio + (t.fine ? '–' + t.fine : '') : '—'],
      ['Luogo', t.luogo || '—'], ['Durata', fmtMin(durata(t)) || '—']];
    if (t.atleti) info.push(['Atleti', t.atleti]);
    var h = '<div class="top"><div class="top-row">' + BACK + '<h1>' + esc(t.titolo || 'Allenamento') + '</h1>' +
      '<button class="icon-btn" data-act="share" aria-label="Condividi"><svg viewBox="0 0 24 24"><path d="M4 12v7h16v-7M12 3v12M7 8l5-5 5 5"/></svg></button></div>' +
      '<div class="sub">' + esc(season(t.date || today())) + ' · ' + esc(t.squadra || 'U15 Bulldogs') + '</div></div>';
    h += '<div class="card"><div class="grid">' + info.map(function (r) { return '<div><div class="k">' + r[0] + '</div><div class="v">' + esc(r[1]) + '</div></div>'; }).join('') + '</div>' +
      ((t.argomenti || []).length ? '<div class="tags" style="margin-top:12px">' + t.argomenti.map(function (g) { return '<button class="tag" data-act="tag" data-tag="' + esc(g) + '" style="border:0">' + esc(g) + '</button>'; }).join('') + '</div>' : '') + '</div>';
    if (t.obiettivo) h += '<div class="card"><h3>Obiettivo</h3><div class="text">' + esc(t.obiettivo) + '</div></div>';
    if ((t.blocchi || []).length) {
      h += '<div class="card"><h3>Scaletta</h3>' + t.blocchi.map(function (b) {
        return '<div class="block"><div class="time"><b>' + (b.minuti ? b.minuti + "'" : '') + '</b>' + esc(b.inizio || '') + '</div><div>' +
          (b.fase && b.fase !== b.titolo ? '<div class="fase">' + esc(b.fase) + '</div>' : '') +
          '<div class="bt">' + esc(b.titolo || '—') + '</div>' + (b.descrizione ? '<div class="text">' + esc(b.descrizione) + '</div>' : '') +
          (b.varianti || []).map(function (v) { return '<div class="var">Variante: ' + esc(v) + '</div>'; }).join('') + '</div></div>';
      }).join('') + '</div>';
    }
    if (t.note) h += '<div class="card"><h3>Note</h3><div class="text">' + esc(t.note) + '</div></div>';
    if ((t.allegati || []).length) {
      h += '<div class="card"><h3>File</h3><div class="files">' + t.allegati.map(function (f) {
        var u = N.url(f.stored);
        var ph = isPdf(f) ? '<canvas data-pdf="' + esc(f.stored) + '"></canvas>' : (u ? '<img src="' + esc(u) + '" alt="" loading="lazy">' : '<span class="pdf-badge">?</span>');
        return '<button class="file" data-act="file" data-s="' + esc(f.stored) + '"><div class="ph">' + ph + '</div><div class="fn">' + (f.attivazione ? 'Attivazione · ' : '') + esc(f.name) + '</div></button>';
      }).join('') + '</div></div>';
    }
    h += '<div class="row" style="margin-top:4px"><button class="btn danger" data-act="del" data-id="' + t.id + '">Elimina</button><button class="btn primary" data-act="edit" data-id="' + t.id + '">Modifica</button></div>';
    return h;
  };
  AFTER.dettaglio = function () {
    Array.prototype.forEach.call(view.querySelectorAll('canvas[data-pdf]'), function (c) { pdfThumb(c.dataset.pdf, c); });
  };

  /* modifica / nuovo */
  var draft = null;
  VIEWS.modifica = function (p) {
    if (!draft || draft._for !== (p.id || 'new')) {
      var base = p.id ? clone(byId(p.id)) : null;
      if (!base) {
        var dt = today(), def = Parser.weekdayDefaults(dt) || {};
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
      '<label class="f"><span>Note</span><textarea data-k="note" placeholder="Com\'è andata, chi mancava…">' + esc(t.note) + '</textarea></label></div>';
    h += '<div class="card"><h3>Scaletta</h3>' + (t.blocchi || []).map(function (b, i) {
      return '<div class="bedit"><div class="bh"><input type="number" inputmode="numeric" data-b="' + i + '" data-bk="minuti" value="' + esc(b.minuti || '') + '" aria-label="Minuti" placeholder="min">' +
        '<span class="grow">Esercizio ' + (i + 1) + '</span>' +
        '<button class="icon-btn" data-act="bup" data-i="' + i + '" aria-label="Sposta su"><svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg></button>' +
        '<button class="icon-btn" data-act="bdel" data-i="' + i + '" aria-label="Togli esercizio"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
        '<input type="text" data-b="' + i + '" data-bk="titolo" value="' + esc(b.titolo) + '" placeholder="Nome esercizio">' +
        '<textarea data-b="' + i + '" data-bk="descrizione" placeholder="Descrizione">' + esc(b.descrizione) + '</textarea>' +
        '<textarea data-b="' + i + '" data-bk="varianti" placeholder="Varianti (una per riga)" style="min-height:48px">' + esc((b.varianti || []).join('\n')) + '</textarea></div>';
    }).join('') + '<button class="btn block" data-act="badd">+ Aggiungi esercizio</button></div>';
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
      return h + '<div class="card"><b>Leggo i file…</b><div class="progress"><i style="width:' + Math.round(imp.done / Math.max(1, imp.total) * 100) + '%"></i></div><div class="hint">' + imp.done + ' di ' + imp.total + '</div></div>';
    }
    var g = imp.groups, sd = imp.senzaData;
    var nSel = g.filter(function (x) { return x.sel; }).length + sd.filter(function (x) { return x.sel && x.date; }).length;
    h += '<div class="card">' + (g.length ? '' : '<p class="hint">Nessun file con la data nel nome.</p>') + g.map(function (x, i) {
      var t = x.t, badge = x.status === 'new' ? '<span class="badge">nuovo</span>' : x.status === 'merge' ? '<span class="badge merge">aggiunge file</span>' : '<span class="badge skip">già presente</span>';
      return '<div class="imp"><input type="checkbox" data-gi="' + i + '"' + (x.sel ? ' checked' : '') + (x.status === 'skip' ? ' disabled' : '') + '>' +
        '<div class="main"><div class="t"><b>' + esc(fmtShort(t.date)) + '</b> · ' + esc(t.titolo) + badge + '</div>' +
        '<div class="m hint">' + esc([t.luogo, fmtMin(t.durata), t.blocchi.length ? t.blocchi.length + ' esercizi letti' : '', t.allegati.length + ' file'].filter(Boolean).join(' · ')) + '</div></div></div>';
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
    var chain = Promise.resolve();
    list.forEach(function (f) {
      chain = chain.then(function () {
        if (seen[f.name.toLowerCase()]) { N.del(f.stored); return; }
        seen[f.name.toLowerCase()] = true;
        if (!isPdf(f)) { imp.pendingFiles.push(f); return; }
        return pdfText(f.stored).then(function (txt) { f.pdf = Parser.parsePdfText(txt); }, function () { f.pdf = null; })
          .then(function () { imp.pendingFiles.push(f); });
      }).then(function () { imp.done++; if (stack[stack.length - 1].name === 'importa') render(); });
    });
    chain.then(function () { buildReview(); });
  }
  function buildReview() {
    var known = knownFiles();
    var fresh = imp.pendingFiles.filter(function (f) { return !known[f.name.toLowerCase()]; });
    var dup = imp.pendingFiles.length - fresh.length;
    imp.pendingFiles.forEach(function (f) { if (known[f.name.toLowerCase()]) N.del(f.stored); });
    imp.pendingFiles = fresh;
    var res = Parser.groupImports(fresh);
    imp.groups = res.trainings.map(function (t) {
      var ex = db.allenamenti.filter(function (a) { return a.date === t.date; })[0];
      return { t: t, existing: ex ? ex.id : null, status: ex ? 'merge' : 'new', sel: true };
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
        if (!(e.blocchi || []).length && x.t.blocchi.length) e.blocchi = x.t.blocchi;
        x.t.argomenti.forEach(function (g) { if ((e.argomenti || []).indexOf(g) < 0) (e.argomenti = e.argomenti || []).push(g); });
        e.modificato = new Date().toISOString(); m++;
      } else {
        var t = x.t; t.id = uid(); t.creato = t.modificato = new Date().toISOString(); db.allenamenti.push(t); n++;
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

  VIEWS.stat = function () {
    var all = sorted();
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
    all.forEach(function (t) { (t.argomenti || []).forEach(function (g) { var k = g.toLowerCase(); if (!tags[k]) tags[k] = { name: g, n: 0, last: '' }; tags[k].n++; if (t.date > tags[k].last) tags[k].last = t.date; }); });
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
    return h;
  };

  VIEWS.altro = function () {
    var n = db.allenamenti.length;
    return '<div class="top"><h1>Importa ed esporta</h1><div class="sub">Versione ' + esc(N.version()) + '</div></div>' +
      '<div class="card menu"><h3>Importa</h3><p>PDF e foto dalla cartella di Drive. Puoi rifarlo quando vuoi: i file già presenti vengono saltati.</p><button class="btn accent block" data-act="import">Importa file</button></div>' +
      '<div class="card menu"><h3>Per Basket Archive</h3><p>Un file con tutti gli allenamenti, la scaletta e i nomi dei file originali di Drive.</p>' +
      '<button class="btn block" data-act="expjson"' + (n ? '' : ' disabled') + '>Esporta per Basket Archive (.json)</button>' +
      '<button class="btn block" data-act="expcsv"' + (n ? '' : ' disabled') + '>Esporta tabella (.csv)</button></div>' +
      '<div class="card menu"><h3>Copia di sicurezza</h3><p>Salva l\'archivio (per esempio su Drive) e ripristinalo se cambi telefono. Le foto e i PDF restano su Drive: dopo il ripristino reimportali e verranno ricollegati.</p>' +
      '<button class="btn block" data-act="backup"' + (n ? '' : ' disabled') + '>Salva copia</button><button class="btn block" data-act="restore">Ripristina copia</button></div>';
  };

  /* ---------- esportazioni ---------- */
  function exportObj(withInternal) {
    return {
      formato: 'archivio-allenamenti', versione: 1, esportato: new Date().toISOString(), squadra: 'U15 Bulldogs',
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
        if (withInternal) { o.allegati = t.allegati || []; o.fonte = t.fonte; o.creato = t.creato; o.modificato = t.modificato; }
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
  window.onFileSaved = function (ok) { toast(ok ? 'File salvato' : 'Salvataggio annullato'); };
  window.onBackupPicked = function (text) {
    var o; try { o = JSON.parse(text); } catch (e) { toast('Questo file non è una copia dell\'archivio'); return; }
    if (!o || o.formato !== 'archivio-allenamenti' || !o.allenamenti) { toast('Questo file non è una copia dell\'archivio'); return; }
    confirmSheet('Ripristinare la copia?', 'Aggiungo ' + o.allenamenti.length + ' allenamenti; quelli con lo stesso codice vengono sostituiti.', 'Ripristina', function () {
      o.allenamenti.forEach(function (x) {
        var t = { id: x.id || uid(), date: x.data, titolo: x.titolo, squadra: x.squadra || 'U15 Bulldogs', luogo: x.luogo, inizio: x.inizio, fine: x.fine, durata: x.durata,
          atleti: x.atleti, obiettivo: x.obiettivo, note: x.note, argomenti: x.argomenti || [],
          blocchi: (x.scaletta || []).map(function (b) { return { fase: b.fase, minuti: b.minuti, inizio: b.inizio, fine: b.fine, titolo: b.titolo, descrizione: b.descrizione, varianti: b.varianti || [] }; }),
          allegati: (x.allegati || []).filter(function (a) { return N.url(a.stored); }), fonte: x.fonte || 'copia', creato: x.creato, modificato: x.modificato };
        var i = db.allenamenti.findIndex(function (a) { return a.id === t.id; });
        if (i >= 0) db.allenamenti[i] = t; else db.allenamenti.push(t);
      });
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

  /* ---------- azioni ---------- */
  var ACT = {
    back: function () { back(); },
    'new': function () { draft = null; go('modifica', {}); },
    open: function (el) { go('dettaglio', { id: el.dataset.id }); },
    edit: function (el) { draft = null; go('modifica', { id: el.dataset.id }); },
    tag: function (el) { ui.q = el.dataset.tag; ui.mese = ''; tab('lista'); },
    file: function (el) { N.open(el.dataset.s); },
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
    backup: function () { N.saveFile('copia-archivio-allenamenti-' + today() + '.json', 'application/json', JSON.stringify(exportObj(true), null, 2)); },
    restore: function () { N.pickBackup(); }
  };
  view.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
    var fn = ACT[el.dataset.act]; if (fn) fn(el);
  });

  stack = [{ name: 'lista', params: {} }];
  render();
})();
