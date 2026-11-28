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
    'La data la trovi sul foglio o nel nome del file (AAAAMMGG). Un oggetto per ogni allenamento; l\'attivazione è il primo esercizio (n: 0). Se un dato manca lascialo vuoto.'
  ].join('\n');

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
        blocchi: (x.esercizi || []).map(function (e) {
          var t2 = String(e.titolo || '').trim();
          return {
            n: e.n != null ? +e.n : null, minuti: +e.minuti || null, fase: /^attivazione/i.test(t2) || e.n === 0 ? 'Attivazione' : '',
            titolo: t2, descrizione: String(e.descrizione || '').trim(),
            varianti: (e.varianti || []).map(String).filter(Boolean),
            lettura: String(e.disegno || '').trim()
          };
        })
      };
    });
  }

  return { PROMPT: PROMPT, promptFor: promptFor, parse: parse };
})();
