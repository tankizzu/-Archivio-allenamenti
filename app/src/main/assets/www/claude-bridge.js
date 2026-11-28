/* Lettura degli allenamenti con l'app Claude (gratis, col tuo abbonamento):
   l'app prepara la richiesta, Claude legge le foto/PDF e risponde con un blocco JSON,
   l'app lo importa nelle scalette. */
var ClaudeBridge = (function () {
  'use strict';

  var PROMPT = [
    'Leggi i fogli di allenamento allegati (basket, Under 15). Sono fogli scritti a mano su un modello fisso oppure PDF del mio Creator Diagrammi.',
    '',
    'IMPORTANTE: nei disegni ogni freccia, giocatore e oggetto ha un valore. Leggili tutti, uno per uno, e non inventare: se un segno non è chiaro scrivi [non chiaro: ...].',
    '',
    'Modello del foglio a mano: in alto durata (es. 60 MINUTI), numero di atleti, OBIETTIVO e categoria. A sinistra la descrizione con i minuti di ogni parte e il numero dell\'esercizio in un riquadro ([1], [2]...). Le righe in rosso sono varianti o regole. I disegni sono nei campi a destra e in fondo: il numero nel riquadro vicino al campo dice di quale esercizio è.',
    '',
    'Legenda (Creator Diagrammi, convenzioni FIBA):',
    '- attaccanti: numero nel cerchio (blu nel Creator); difensori: simbolo FIBA o D1-D5 (rossi nel Creator); C = coach; palla; cono; [R] = rimbalzo',
    '- palleggio = linea a zig-zag; passaggio = linea tratteggiata; tiro = linea continua con trattini perpendicolari; scivolamento = tratteggiata con puntini; movimento senza palla = linea continua; blocco = linea continua con barra a T; consegnato = tre segmenti affiancati; giro frontale/dorsale = freccia curva; arresto a 1 o 2 tempi = due piedi',
    '',
    'Per ogni disegno scrivi una lettura chiara: dove sono i giocatori (angolo, ala, punta, gomito, post basso/alto, lunetta, area, metà campo; destra/sinistra come si vede nel disegno), chi ha la palla, poi le azioni in ordine (chi passa a chi, chi palleggia verso dove, chi taglia, chi blocca, chi tira).',
    '',
    'Rispondi SOLO con un blocco di codice json in questo formato:',
    '```json',
    '{"formato":"lettura-allenamenti","versione":1,"allenamenti":[',
    '  {"data":"AAAA-MM-GG","titolo":"...","durata":60,"atleti":"8-10","obiettivo":"...","categoria":"U15",',
    '   "esercizi":[{"n":1,"minuti":10,"titolo":"...","descrizione":"...","varianti":["..."],"disegno":"lettura del disegno"}]}',
    ']}',
    '```',
    'La data la trovi sul foglio o nel nome del file (AAAAMMGG). Un oggetto per ogni allenamento; l\'attivazione è il primo esercizio (n: 0). Se un dato manca lascialo vuoto.',
    '',
    'Solo per i fogli a mano: in ogni esercizio aggiungi "riquadri", la lista dei campi del foglio dove c\'è il suo disegno, così l\'app ritaglia il disegno dalla foto. Codici dei campi:',
    '- colonna destra con 6 campi piccoli (metà campo): D1 in alto … D6 in basso',
    '- colonna destra con 2 campi lunghi (campo intero): A1 in alto, A2 sotto',
    '- riga in basso con 4 campi interi: B1 a sinistra … B4 a destra',
    '- per metà di un campo intero aggiungi a (metà alta) o b (metà bassa): A1a, B3b…',
    'Se l\'allenamento ha più foto (es. attivazione e scheda), aggiungi "foto" con una parola del nome del file, es. "foto":"attivazione".',
    'Esempio: {"n":2,"titolo":"...","riquadri":["D2","D3"]}'
  ].join('\n');

  /* campi del modello del foglio a mano, in percentuale della pagina: [sinistra, alto, destra, basso] */
  var X = { B1: [5.6, 26.6], B2: [28.2, 49.3], B3: [50.9, 71.9], B4: [73.4, 94.4] };
  var SLOTS = {
    D1: [73.4, 8.6, 94.4, 22.6], D2: [73.4, 23.2, 94.4, 37.2], D3: [73.4, 37.8, 94.4, 51.8],
    D4: [73.4, 52.5, 94.4, 66.4], D5: [73.4, 67.1, 94.4, 81.0], D6: [73.4, 81.7, 94.4, 95.6],
    A1: [73.4, 8.6, 94.4, 37.2], A2: [73.4, 37.8, 94.4, 66.4]
  };
  Object.keys(X).forEach(function (k) { SLOTS[k] = [X[k][0], 67.1, X[k][1], 95.6]; });
  /** Riquadro in percentuale (x, y, w, h) da un codice ("B3a") o da {x,y,w,h}; null se non valido. */
  function box(r) {
    if (r && typeof r === 'object' && !Array.isArray(r)) {
      if (r.campo) return box(String(r.campo));
      var o = { x: +r.x, y: +r.y, w: +r.w, h: +r.h };
      if ([o.x, o.y, o.w, o.h].some(isNaN) || o.w <= 0 || o.h <= 0) return null;
      if (o.x + o.w <= 1.01 && o.y + o.h <= 1.01) { o.x *= 100; o.y *= 100; o.w *= 100; o.h *= 100; }
      return o;
    }
    var m = /^\s*([ABD]\d)\s*([ab])?\s*$/i.exec(String(r || ''));
    if (!m) return null;
    var s = SLOTS[m[1].toUpperCase()]; if (!s) return null;
    var y0 = s[1], y1 = s[3];
    if (m[2] && m[1][0].toUpperCase() !== 'D') { var mid = (y0 + y1) / 2; if (m[2].toLowerCase() === 'a') y1 = mid; else y0 = mid; }
    // un po' di margine: giocatori e numeri disegnati appena fuori dal campo
    var p = 1.5, x0 = Math.max(0, s[0] - p), x1 = Math.min(100, s[2] + p);
    y0 = Math.max(0, y0 - p); y1 = Math.min(100, y1 + p);
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  function promptFor(dates) {
    if (!dates || !dates.length) return PROMPT;
    return PROMPT + '\n\nAllenamenti da leggere: ' + dates.join(', ') + '.';
  }

  /** Estrae il blocco JSON dalla risposta incollata (anche con testo intorno). */
  function parse(text) {
    if (!text) throw new Error('vuoto');
    var t = String(text);
    var m = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (m) t = m[1];
    var a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b < a) throw new Error('nessun blocco');
    var o = JSON.parse(t.slice(a, b + 1));
    var list = o.allenamenti || (o.data ? [o] : null);
    if (!list || !list.length) throw new Error('nessun allenamento');
    return list.map(function (x) {
      return {
        date: /^\d{4}-\d{2}-\d{2}$/.test(x.data || '') ? x.data : '',
        titolo: String(x.titolo || '').trim(),
        durata: +x.durata || null,
        atleti: x.atleti ? String(x.atleti) : '',
        obiettivo: String(x.obiettivo || '').trim(),
        solo: String(o.solo || x.solo || '').toLowerCase() === 'disegni',
        blocchi: (x.esercizi || []).map(function (e) {
          var t2 = String(e.titolo || '').trim();
          return {
            n: e.n != null ? +e.n : null, minuti: +e.minuti || null, fase: /^attivazione/i.test(t2) || e.n === 0 ? 'Attivazione' : '',
            titolo: t2, descrizione: String(e.descrizione || '').trim(),
            varianti: (e.varianti || []).map(String).filter(Boolean),
            lettura: String(e.disegno || '').trim(),
            riquadri: (Array.isArray(e.riquadri) ? e.riquadri : e.riquadri ? [e.riquadri] : []).map(function (r) {
              var b = box(r); if (!b) return null;
              b.foto = String((r && r.foto) || e.foto || x.foto || '');
              return b;
            }).filter(Boolean)
          };
        })
      };
    });
  }

  return { PROMPT: PROMPT, promptFor: promptFor, parse: parse, box: box };
})();
