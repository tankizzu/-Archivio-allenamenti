/* Archivio Allenamenti — collegamento con Basket Archive.
 * Legge gli allenamenti (programmi) dal «ponte» di Basket Archive: POST { fn, args, chiave } → { ok, r }.
 * Solo letture: getExercises('allenamenti') e getExercises('esercizi'). Non scrive nulla in Basket Archive.
 * Indirizzo e chiave restano nel localStorage del telefono: non finiscono nell'archivio né nelle copie di sicurezza.
 */
(function () {
  'use strict';

  var K_URL = 'aa_ba_url', K_KEY = 'aa_ba_chiave', K_DAL = 'aa_ba_dal';
  var RE_URL = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;

  function get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function set(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); return true; } catch (e) { return false; } }

  function config() { return { url: get(K_URL), chiave: get(K_KEY), dal: get(K_DAL) }; }
  function setConfig(c) {
    if ('url' in c) set(K_URL, c.url); if ('chiave' in c) set(K_KEY, c.chiave); if ('dal' in c) set(K_DAL, c.dal);
  }
  function validUrl(u) { return RE_URL.test(String(u || '').trim()); }
  function ready() { var c = config(); return validUrl(c.url) && !!c.chiave; }

  /** Chiama una funzione del ponte. post(url, body, cb(ok, testo)) è il trasporto (nativo sul telefono). */
  function call(post, fn, args) {
    var c = config();
    return new Promise(function (ok, ko) {
      if (!validUrl(c.url) || !c.chiave) { ko(new Error('Collegamento non configurato')); return; }
      post(c.url, JSON.stringify({ fn: fn, args: args || [], chiave: c.chiave }), function (good, text) {
        if (!good) { ko(new Error('Connessione a Basket Archive non riuscita. Controlla internet e l\'indirizzo.')); return; }
        var q = null; try { q = JSON.parse(text); } catch (e) { q = null; }
        if (!q || typeof q !== 'object') { ko(new Error('Risposta di Basket Archive non valida (indirizzo giusto?)')); return; }
        if (q.ok === false) { ko(new Error(String(q.errore || 'Basket Archive ha risposto con un errore'))); return; }
        ok(q.r);
      });
    });
  }

  /* ---------- da programma di Basket Archive ad allenamento dell'Archivio ---------- */
  function parseJson(v, def) { try { var o = JSON.parse(v || ''); return o == null ? def : o; } catch (e) { return def; } }
  function parseProg(v) {
    var o = parseJson(v, {}) || {};
    return { inizio: o.inizio || { min: 0, testo: '' }, items: Array.isArray(o.items) ? o.items : [], fine: o.fine || { min: 0, testo: '' } };
  }
  function parseVars(v) { var a = parseJson(v, []); return Array.isArray(a) ? a : []; }
  function imgTokens(v) { return String(v || '').split(/\s+/).filter(Boolean); }
  function driveId(v) { var m = String(v || '').match(/[-\w]{25,}/); return m ? m[0] : ''; }
  function exTitle(e) { return (e && (e['Nome'] || String(e['Obiettivo'] || '').slice(0, 60))) || 'Esercizio'; }
  function trainTitle(d) { return String(d['Obiettivo'] || '').trim().split('\n')[0].slice(0, 90) || 'Allenamento'; }

  /** Indice degli esercizi per ID, seguendo le nuove versioni («Sostituisce»). */
  function exIndex(list) {
    var by = {}, repl = {};
    (list || []).forEach(function (e) { by[e.ID] = e; if (e['Sostituisce']) repl[e['Sostituisce']] = e.ID; });
    return function (id) { var k = id, n = 0; while (!by[k] && repl[k] && n++ < 30) k = repl[k]; return by[k] || null; };
  }
  function varOf(it, e) {
    if (!e || typeof it.var !== 'string') return null;
    var vs = parseVars(e['Variabili']), vi = +it.vi || 0, nm = function (v) { return String((v && v.nome) || '').trim(); };
    if (vs[vi] && nm(vs[vi]) === it.var) return { v: vs[vi], i: vi };
    for (var k = 0; k < vs.length; k++) if (it.var && nm(vs[k]) === it.var) return { v: vs[k], i: k };
    return vs[vi] ? { v: vs[vi], i: vi } : null;
  }
  function varName(v, i) { return String((v && v.nome) || '').trim() || 'Variabile ' + (i + 1); }

  /** Un esercizio del programma → blocco della scaletta (titolo, minuti, descrizione, varianti, immagini). */
  function block(it, exOf, att) {
    var e = exOf(it.id), f = varOf(it, e), b = { minuti: +it.min || null };
    if (f) b.titolo = exTitle(e) + ' – variabile: ' + varName(f.v, f.i);
    else b.titolo = e ? exTitle(e) : (it.tit || 'Esercizio');
    var svo = it.testo || (f ? String(f.v.testo || '') : e ? String(e['Svolgimento'] || '') : '');
    b.descrizione = String(svo || '').trim();
    // variabili scelte per questa voce (solo scritta) → varianti
    var vars = [];
    if (e && !f && Array.isArray(it.vt)) {
      parseVars(e['Variabili']).forEach(function (v, i) {
        var key = String(v.nome || '').trim() || '#' + i;
        if (it.vt.indexOf(key) >= 0) vars.push(varName(v, i) + (String(v.testo || '').trim() ? ': ' + String(v.testo).trim() : ''));
      });
    }
    if (vars.length) b.varianti = vars;
    var imgs = f ? (f.v.img || []).concat(f.v.dimg || []) : e ? imgTokens(e['Immagine']) : (it.img ? [it.img] : []);
    if (Array.isArray(it.s) && f) imgs = imgs.filter(function (u, j) { return it.s.indexOf(j) >= 0; });
    b._img = imgs.map(driveId).filter(Boolean).slice(0, 2);
    b._ba = it.id || '';
    if (e && e['Fondamentale']) b._fond = String(e['Fondamentale']);
    if (att) b.fase = 'Attivazione';
    return b;
  }

  /** Record «allenamenti» di Basket Archive → dati per l'Archivio (senza data e senza id). */
  function convert(d, exOf) {
    var p = parseProg(d['Programma']), blocchi = [];
    var attEx = Array.isArray(p.inizio && p.inizio.ex) ? p.inizio.ex : [];
    if (+p.inizio.min || p.inizio.testo || attEx.length) {
      var desc = [String(p.inizio.testo || '').trim()].concat(attEx.map(function (it) {
        var x = block(it, exOf, true); return '• ' + x.titolo + (x.descrizione ? ': ' + x.descrizione : '');
      })).filter(Boolean).join('\n');
      blocchi.push({ titolo: 'Attivazione', minuti: +p.inizio.min || null, descrizione: desc, _img: [] });
    }
    p.items.forEach(function (it) { blocchi.push(block(it, exOf, false)); });
    if (+p.fine.min || p.fine.testo) blocchi.push({ titolo: 'Fine allenamento', minuti: +p.fine.min || null, descrizione: String(p.fine.testo || '').trim(), _img: [] });
    var tot = blocchi.reduce(function (a, b) { return a + (b.minuti || 0); }, 0);
    var fond = []; blocchi.forEach(function (b) { String(b._fond || '').split(/[,;\n]/).forEach(function (x) { x = x.trim(); if (x && fond.indexOf(x) < 0) fond.push(x); }); });
    return {
      titolo: trainTitle(d),
      obiettivo: String(d['Obiettivo'] || '').trim(),
      categoria: String(d['Età/Categoria'] || '').trim(),
      durata: (+d['Durata'] || tot || null),
      blocchi: blocchi,
      fondamentali: fond,
      firma: String(d['Programma'] || '') + '|' + String(d['Obiettivo'] || '') + '|' + String(d['Età/Categoria'] || '')
    };
  }

  /** Data «di creazione» del record (campo Data) in AAAA-MM-GG, ora locale. */
  function recordDate(d) {
    var v = d['Data']; if (!v) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return String(v);
    var x = new Date(v); if (isNaN(x)) return '';
    return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2);
  }

  function thumbUrl(id) { return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w720'; }

  window.BALink = {
    config: config, setConfig: setConfig, validUrl: validUrl, ready: ready, call: call,
    exIndex: exIndex, convert: convert, recordDate: recordDate, thumbUrl: thumbUrl
  };
})();
