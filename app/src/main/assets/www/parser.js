/* Lettura dei file allenamento: nome file, testo dei PDF, raggruppamento per data.
   Funziona sia nell'app sia in Node (per i test in tools/). */
(function (root) {
  'use strict';

  // Orari fissi degli allenamenti U15 Bulldogs: usati quando il file non li dice (foto dei fogli).
  var SETTIMANA = {
    1: { luogo: 'Piazzi (Morlupo)', inizio: '17:30', fine: '19:00' },
    3: { luogo: 'Nervi (Rignano)', inizio: '19:00', fine: '20:00' },
    5: { luogo: 'Nervi (Rignano)', inizio: '18:30', fine: '20:00' }
  };

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function minutesBetween(a, b) {
    if (!a || !b) return null;
    var x = a.split(':'), y = b.split(':');
    var d = (+y[0] * 60 + +y[1]) - (+x[0] * 60 + +x[1]);
    return d > 0 ? d : null;
  }

  function normTime(t) {
    if (!t) return '';
    var p = t.replace('.', ':').split(':');
    return pad(+p[0]) + ':' + p[1];
  }

  function splitCamel(s) {
    // "DifesaSenzaPalla" -> "Difesa Senza Palla" (solo parole attaccate)
    return s.replace(/([a-zàèéìòù])([A-Z])/g, '$1 $2');
  }

  function cleanTitle(s) {
    s = s.replace(/_/g, ' ');
    s = splitCamel(s);
    s = s.replace(/\s*&\s*/g, ' & ').replace(/\s*\+\s*/g, ' + ');
    s = s.replace(/\s{2,}/g, ' ').trim();
    return s;
  }

  /** "20261124 - Passaggio (schiacciato).pdf" -> { date, title, isActivation, ext } */
  function parseFileName(name) {
    var base = String(name || '').replace(/^.*[\\/]/, '');
    var ext = (base.match(/\.([A-Za-z0-9]+)$/) || [, ''])[1].toLowerCase();
    var stem = ext ? base.slice(0, -(ext.length + 1)) : base;
    var m = stem.match(/^(\d{4})(\d{2})(\d{2})\s*[-_ ]\s*(.*)$/);
    var date = null, rest = stem;
    if (m) {
      var y = +m[1], mo = +m[2], d = +m[3];
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) { date = m[1] + '-' + m[2] + '-' + m[3]; rest = m[4]; }
    }
    rest = rest.replace(/\s*[-_]\s*\d{4}-\d{2}-\d{2}\s*$/, '').replace(/\s*\(\d+\)\s*$/, '');
    var isActivation = /^attivazione(?=[\s_-]|$)/i.test(rest);
    if (isActivation) rest = rest.replace(/^attivazione[\s_-]*/i, '');
    return { date: date, title: cleanTitle(rest), isActivation: isActivation, ext: ext };
  }

  var MARKER = /(?:(\d{1,2})[ \t]+)?(\d{1,3})[ \t]*[′'’]\s*(\d{1,2}[:.]\d{2})\s*[–—-]\s*(\d{1,2}[:.]\d{2})/g;
  var FASI = ['Attivazione', 'Fine allenamento', 'Defaticamento', 'Riscaldamento', 'Partita'];

  var BOLD = '\u0002';
  function clean(l) { return String(l).split(BOLD).join(''); }
  function isFase(l) {
    return FASI.some(function (f) { return l.toLowerCase() === f.toLowerCase(); });
  }

  // Righe andate a capo nel PDF: se la riga dopo comincia in minuscolo, con "(" o "-", è la continuazione.
  function joinWrapped(lines) {
    var out = [];
    lines.forEach(function (l) {
      if (out.length && /^[a-zàèéìòù(\-–]/.test(l) && !/^VAR/i.test(l)) out[out.length - 1] += ' ' + l;
      else out.push(l);
    });
    return out;
  }

  /** Testo estratto da un PDF fatto al PC -> intestazione e scaletta. */
  function parsePdfText(text) {
    var out = { title: '', date: null, luogo: '', inizio: '', fine: '', durata: null, categoria: '', blocchi: [] };
    if (!text) return out;
    // le righe in grassetto arrivano dall'app con BOLD davanti (titoli degli esercizi)
    var lines = String(text).replace(/\r/g, '').split('\n')
      .map(function (l) { var b = l.indexOf(BOLD) >= 0; l = clean(l).replace(/\s+/g, ' ').trim(); return l && b ? BOLD + l : l; })
      .filter(function (l) { var c = clean(l); return c && !/^©/.test(c) && !/ideato da/i.test(c); });
    var joined = lines.join('\n');

    for (var i = 0; i < lines.length; i++) {
      var cl = clean(lines[i]);
      if (!/^(data|luogo|orario|durata|categoria)\s*:/i.test(cl) && !MARKER.test(cl)) { out.title = cl; break; }
      MARKER.lastIndex = 0;
    }
    MARKER.lastIndex = 0;

    var head = clean(joined).split(MARKER)[0] || clean(joined);
    MARKER.lastIndex = 0;
    var md = head.match(/Data\s*:\s*(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/i);
    if (md) {
      var yy = md[3].length === 2 ? '20' + md[3] : md[3];
      out.date = yy + '-' + pad(+md[2]) + '-' + pad(+md[1]);
    }
    var stop = '(?=\\s+(?:Data|Luogo|Orario|Durata|Categoria)\\s*:|\\n|$)';
    var ml = head.match(new RegExp('Luogo\\s*:\\s*(.+?)' + stop, 'i'));
    if (ml) out.luogo = ml[1].trim();
    var mo = head.match(/Orario\s*:\s*(\d{1,2}[:.]\d{2})\s*[–—-]\s*(\d{1,2}[:.]\d{2})/i);
    if (mo) { out.inizio = normTime(mo[1]); out.fine = normTime(mo[2]); }
    var mdur = head.match(/Durata\s*:\s*(\d+)/i);
    if (mdur) out.durata = +mdur[1];
    var mc = head.match(new RegExp('Categoria\\s*:\\s*(.+?)' + stop, 'i'));
    if (mc) out.categoria = mc[1].trim();
    if (!out.durata) out.durata = minutesBetween(out.inizio, out.fine);

    // Scaletta: ogni blocco comincia con "[n] MM′ HH:MM – HH:MM"
    var marks = [], m;
    MARKER.lastIndex = 0;
    while ((m = MARKER.exec(joined))) {
      marks.push({ start: m.index, end: MARKER.lastIndex, n: m[1] ? +m[1] : null, min: +m[2], a: normTime(m[3]), b: normTime(m[4]) });
    }
    var carry = '';
    for (var k = 0; k < marks.length; k++) {
      var mk = marks[k];
      var body = joined.slice(mk.end, k + 1 < marks.length ? marks[k + 1].start : joined.length);
      // testo sulla stessa riga prima del marcatore successivo: è l'inizio del titolo del blocco dopo
      var nextCarry = '';
      if (k + 1 < marks.length) {
        var lastNl = body.lastIndexOf('\n');
        var tail = clean(body.slice(lastNl + 1)).trim();
        if (tail && lastNl >= 0) { nextCarry = tail; body = body.slice(0, lastNl); }
      }
      var bl = body.split('\n').map(function (l) { return l.trim(); }).filter(function (l) { return clean(l); });
      var fase = '';
      if (bl.length && bl[0] && body.charAt(0) !== '\n') {
        // resto della riga del marcatore: è una fase solo se è "Attivazione", "Fine allenamento"...
        if (isFase(clean(bl[0]))) fase = clean(bl.shift());
      }
      var hasBold = bl.some(function (l) { return l.charAt(0) === BOLD && !/^(\d{1,2}\s*)+$/.test(clean(l)); });
      var varianti = [], desc = [], titolo = '';
      if (hasBold) {
        // PDF letto dall'app: il titolo è la prima riga in grassetto, il resto è descrizione
        var rest = [], inTitle = false;
        bl.forEach(function (l) {
          var c = clean(l), b = l.charAt(0) === BOLD;
          if (/^(\d{1,2}\s*)+$/.test(c)) return;
          if (!titolo && b) { titolo = c; inTitle = true; }
          else if (inTitle && b) titolo += ' ' + c; // titolo andato a capo
          else { inTitle = false; rest.push(c); }
        });
        bl = joinWrapped(rest);
        carry = nextCarry;
      } else {
        bl = bl.map(clean).filter(function (l) { return !/^(\d{1,2}\s*)+$/.test(l); });
        bl = joinWrapped(bl);
        if (carry && bl.length) bl[0] = carry + ' ' + bl[0];
        else if (carry) bl.unshift(carry);
        carry = nextCarry;
        titolo = bl.length ? bl.shift() : '';
      }
      bl.forEach(function (l) {
        var v = l.match(/^VAR(?:IANTE)?\s*\d*\s*[-–—>:\s]*(.*)$/i);
        if (v) varianti.push(v[1].trim());
        else desc.push(l);
      });
      // "Attivazione 1 - skip ..." -> titolo "Attivazione", il resto in descrizione
      if (fase && titolo.toLowerCase().indexOf(fase.toLowerCase() + ' ') === 0) {
        desc.unshift(titolo.slice(fase.length).trim());
        titolo = fase;
      }
      if (!titolo && fase) titolo = fase;
      // numeri dei disegni rimasti attaccati al titolo ("1 Mirror", "Close out 3")
      if (!hasBold) titolo = titolo.replace(/^(\d{1,2}\s+)+(?=[A-Za-zÀ-ú])/, '').replace(/(\s+\d{1,2})+$/, '').trim();
      // "Esercizio – variabile: …" -> stesso esercizio, con la variante
      var mv = titolo.match(/^(.*?)\s*[–—-]\s*variabil[ei]\s*:?\s*(.*)$/i);
      if (mv && mv[1]) { titolo = mv[1].trim(); if (mv[2]) varianti.unshift(mv[2].trim()); }
      out.blocchi.push({
        n: mk.n, minuti: mk.min, inizio: mk.a, fine: mk.b,
        fase: fase, titolo: titolo, descrizione: desc.join('\n'), varianti: varianti
      });
    }
    if (!out.inizio && out.blocchi.length) {
      out.inizio = out.blocchi[0].inizio;
      out.fine = out.blocchi[out.blocchi.length - 1].fine;
      if (!out.durata) out.durata = minutesBetween(out.inizio, out.fine);
    }
    return out;
  }

  function sentence(s) {
    s = String(s || '').trim();
    var up = (s.match(/[A-ZÀÈÉÌÒÙ]/g) || []).length, lo = (s.match(/[a-zàèéìòù]/g) || []).length;
    if (up > 0 && up >= lo * 3) s = s.toLowerCase();
    s = s.replace(/\b(\d)\s*vs\s*(\d)\b/gi, '$1vs$2');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  /** Testo letto da una foto di un foglio scritto a mano -> scaletta approssimativa. */
  function parseHandText(text) {
    var out = { durata: null, atleti: '', obiettivo: '', blocchi: [] };
    if (!text) return out;
    var lines = String(text).replace(/\r/g, '').split('\n').map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    var cur = null;
    lines.forEach(function (l) {
      var m;
      if (!cur && (m = l.match(/^(\d{2,3})\s*MIN(UTI)?\b/i))) { out.durata = +m[1]; return; }
      if ((m = l.match(/^(\d{1,2}\s*-\s*\d{1,2}|\d{1,2})\s*ATLETI/i))) { out.atleti = m[1].replace(/\s/g, ''); return; }
      if ((m = l.match(/^OBIETTIVO\s*:?\s*(.*)$/i))) { out.obiettivo = sentence(m[1]); return; }
      if (/^(MIN\s+DESCRIZIONE|DESCRIZIONE|U\d{2}|\d{4}\s\d{2}\s\d{2}|R|\d{1,2}|[+\-•])$/i.test(l)) return;
      if ((m = l.match(/^(\d{1,2})\s*['’′`´]\s*(.*)$/))) {
        var rest = m[2].trim(), v = rest.match(/^VAR(?:IANTE)?\s*\d*\s*[-–>:]*\s*(.*)$/i);
        if (v && cur) { cur.varianti.push(sentence(v[1])); cur.minuti = (cur.minuti || 0) + +m[1]; return; }
        cur = { n: null, minuti: +m[1], inizio: '', fine: '', fase: '', titolo: sentence(rest.replace(/^[•\-]\s*/, '')), descrizione: '', varianti: [] };
        if (/^attivazione\b/i.test(cur.titolo)) cur.fase = 'Attivazione';
        out.blocchi.push(cur);
        return;
      }
      if (!cur) return;
      var vv = l.match(/^VAR(?:IANTE)?\s*\d*\s*[-–>:]*\s*(.*)$/i);
      if (vv) { if (vv[1]) cur.varianti.push(sentence(vv[1])); return; }
      if (!cur.titolo) { cur.titolo = sentence(l); return; }
      cur.descrizione += (cur.descrizione ? '\n' : '') + sentence(l.replace(/^[•\-]\s*/, ''));
    });
    return out;
  }

  var STOP = { di: 1, del: 1, della: 1, dello: 1, dei: 1, degli: 1, delle: 1, in: 1, con: 1, su: 1, sul: 1, sulla: 1, a: 1, al: 1, alla: 1, e: 1, ed: 1,
    il: 1, lo: 1, la: 1, le: 1, i: 1, gli: 1, un: 1, una: 1, per: 1, da: 1, dal: 1, dalla: 1, tra: 1, fra: 1, the: 1 };
  var SINONIMI = { 'uno contro uno': '1vs1', 'due contro due': '2vs2', 'tre contro tre': '3vs3', 'quattro contro quattro': '4vs4', 'cinque contro cinque': '5vs5',
    'dai e vai': 'daievai', 'dai vai': 'daievai', 'give and go': 'daievai', 'ball handling': 'palleggio', 'tiro libero': 'tirolibero', 'terzo tempo': 'terzotempo', '3 tempo': 'terzotempo', '3° tempo': 'terzotempo',
    'taglia fuori': 'tagliafuori', 'pick and roll': 'pickroll', 'pick & roll': 'pickroll', 'blocco e giro': 'pickroll' };

  function stripAccents(s) { return s.normalize ? s.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : s; }
  function stem(w) {
    if (/^\d/.test(w)) return w;
    if (w.length > 4) w = w.replace(/[aeiou]+$/, '').replace(/([cg])h$/, '$1');
    return w;
  }
  /** Chiave di un esercizio: nomi scritti in modo diverso danno la stessa chiave. */
  function exerciseKey(title) {
    var s = stripAccents(String(title || '').toLowerCase());
    s = s.replace(/\(.*?\)/g, ' ').replace(/[’'`]/g, ' ');
    s = s.replace(/(\d)\s*(?:vs|v|c|contro|x|-)\s*(\d)/g, '$1vs$2');
    Object.keys(SINONIMI).forEach(function (k) { s = s.split(k).join(' ' + SINONIMI[k] + ' '); });
    var words = s.replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(function (w) { return w && !STOP[w]; }).map(stem);
    var seen = {}; words = words.filter(function (w) { if (seen[w]) return false; seen[w] = 1; return true; });
    return words.sort().join(' ');
  }
  function lev(a, b) {
    var m = a.length, n = b.length, prev = [], cur, i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur = [i];
      for (j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  /** Quanto si somigliano due chiavi (0-1). */
  function similarity(k1, k2) {
    if (!k1 || !k2) return 0;
    if (k1 === k2) return 1;
    var a = k1.split(' '), b = k2.split(' ');
    // parole uguali o quasi uguali (errori di battitura)
    var used = {}, match = 0;
    a.forEach(function (w) {
      for (var i = 0; i < b.length; i++) {
        if (used[i]) continue;
        var x = b[i];
        if (w === x || (w.length > 4 && x.length > 4 && lev(w, x) <= 1) || (w.length > 5 && x.indexOf(w) === 0) || (x.length > 5 && w.indexOf(x) === 0)) { used[i] = 1; match++; break; }
      }
    });
    var jac = match / (a.length + b.length - match);
    var whole = 1 - lev(k1, k2) / Math.max(k1.length, k2.length);
    // uno contenuto nell'altro: "passaggio" e "passaggio schiacciato"
    var contained = match === Math.min(a.length, b.length) ? 0.75 : 0;
    return Math.max(jac, whole, contained);
  }

  /** Argomenti dal titolo: "Ball Handling + Situazione di gioco 1vs1" -> ["Ball handling", "Situazione di gioco 1vs1"] */
  function tagsFromTitle(title) {
    return String(title || '').split(/\s*[+&\/]\s*/)
      .map(function (t) { return t.replace(/\(.*?\)/g, '').replace(/\s{2,}/g, ' ').trim(); })
      .filter(function (t) { return t.length > 1; })
      .map(function (t) { return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase().replace(/\b1 ?vs ?1\b/, '1vs1'); });
  }

  function weekdayDefaults(date) {
    if (!date) return null;
    var p = date.split('-');
    var wd = new Date(+p[0], +p[1] - 1, +p[2]).getDay();
    return SETTIMANA[wd] || null;
  }

  /**
   * files: [{ name, stored, mime, size, pdf: risultato di parsePdfText o null }]
   * -> lista di allenamenti nuovi (uno per data), più i file senza data.
   */
  function groupImports(files) {
    var byDate = {}, order = [], senzaData = [];
    files.forEach(function (f) {
      var fn = parseFileName(f.name);
      var date = (f.pdf && f.pdf.date) || fn.date;
      var item = { file: f, fn: fn, date: date };
      if (!date) { senzaData.push(item); return; }
      if (!byDate[date]) { byDate[date] = []; order.push(date); }
      byDate[date].push(item);
    });
    order.sort();
    var trainings = order.map(function (date) {
      var items = byDate[date];
      // attivazione prima, poi il resto
      items.sort(function (a, b) { return (b.fn.isActivation ? 1 : 0) - (a.fn.isActivation ? 1 : 0); });
      var main = items.filter(function (i) { return !i.fn.isActivation; });
      var titles = [];
      main.forEach(function (i) {
        var t = (i.file.pdf && i.file.pdf.title) || i.fn.title;
        if (t && titles.indexOf(t) < 0) titles.push(t);
      });
      if (!titles.length) titles.push(items[0].fn.title || 'Allenamento');
      var pdf = null;
      items.forEach(function (i) { if (i.file.pdf && !pdf) pdf = i.file.pdf; });
      var def = weekdayDefaults(date) || {};
      var t = {
        date: date,
        titolo: titles.join(' / '),
        squadra: 'U15 Bulldogs',
        luogo: (pdf && pdf.luogo) || def.luogo || '',
        inizio: (pdf && pdf.inizio) || def.inizio || '',
        fine: (pdf && pdf.fine) || def.fine || '',
        durata: (pdf && pdf.durata) || minutesBetween(def.inizio, def.fine) || null,
        obiettivo: '',
        atleti: '',
        note: '',
        blocchi: [],
        argomenti: [],
        allegati: items.map(function (i) {
          return { name: i.file.name, stored: i.file.stored, mime: i.file.mime || '', size: i.file.size || 0, attivazione: i.fn.isActivation };
        }),
        fonte: pdf ? 'pdf' : 'foto'
      };
      items.forEach(function (i) {
        if (i.file.pdf) t.blocchi = t.blocchi.concat(i.file.pdf.blocchi);
      });
      if (!t.blocchi.length) {
        items.forEach(function (i) {
          if (!i.file.ocr) return;
          var h = parseHandText(i.file.ocr);
          if (h.blocchi.length >= 2) { t.blocchi = t.blocchi.concat(h.blocchi); t.daControllare = true; }
          if (h.durata && !pdf && !i.fn.isActivation) t.durata = h.durata;
          if (h.atleti && !t.atleti) t.atleti = h.atleti;
          if (h.obiettivo && !t.obiettivo) t.obiettivo = h.obiettivo;
        });
      }
      t.allegati.forEach(function (a, k) { var tx = items[k].file.ocr || items[k].file.pdfText; if (tx) a.testo = tx; });
      titles.forEach(function (x) { tagsFromTitle(x).forEach(function (g) { if (t.argomenti.indexOf(g) < 0) t.argomenti.push(g); }); });
      return t;
    });
    return { trainings: trainings, senzaData: senzaData };
  }

  var api = {
    parseFileName: parseFileName, parsePdfText: parsePdfText, groupImports: groupImports,
    tagsFromTitle: tagsFromTitle, parseHandText: parseHandText, exerciseKey: exerciseKey, similarity: similarity, weekdayDefaults: weekdayDefaults, minutesBetween: minutesBetween, SETTIMANA: SETTIMANA
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Parser = api;
})(this);
