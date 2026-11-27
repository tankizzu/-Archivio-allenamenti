// Prova del lettore: node tools/test_parser.js
const P = require('../app/src/main/assets/www/parser.js');
const fs = require('fs');
const assert = require('assert');
const r = P.parsePdfText(fs.readFileSync(__dirname + '/esempio_pdf.txt', 'utf8'));
console.log(JSON.stringify(r, null, 1));
assert.equal(r.title, 'Passaggio (schiacciato)');
assert.equal(r.date, '2026-11-23');
assert.equal(r.luogo, 'Piazzi');
assert.equal(r.durata, 90);
assert.equal(r.categoria, 'Under 15');
assert.equal(r.blocchi.length, 8);
assert.equal(r.blocchi[4].titolo.startsWith('Dai e Vai'), true);
assert.equal(r.blocchi[7].titolo, 'Partita');
const names = ['20261124 - Passaggio (schiacciato).pdf', '20260918_Attivazione_DifesaSenzaPalla.png',
  '20260918_DifesaSenzaPalla.png', '20260914-Attivazione-BallHandling&Passaggio.png',
  '20261111 - Ball Handling+Situazione di gioco 1vs1.jpeg', 'foto.jpg'];
names.forEach(n => console.log(n, '->', JSON.stringify(P.parseFileName(n))));
const g = P.groupImports(names.map((n, i) => ({ name: n, stored: 's' + i, pdf: i === 0 ? r : null })));
g.trainings.forEach(t => console.log(t.date, '|', t.titolo, '|', t.luogo, t.inizio, t.fine, t.durata, '|', t.argomenti.join(', '), '| file:', t.allegati.length, '| blocchi:', t.blocchi.length));
console.log('senza data:', g.senzaData.map(x => x.file.name));
assert.equal(g.trainings.length, 4);
console.log('OK');
const h = P.parseHandText(fs.readFileSync(__dirname + '/esempio_foto.txt', 'utf8'));
console.log(JSON.stringify(h, null, 1));
assert.equal(h.durata, 60);
assert.equal(h.atleti, '8-10');
assert.equal(h.blocchi.length, 2);
console.log('OK foto');
const r2 = P.parsePdfText(fs.readFileSync(__dirname + '/esempio_pdf2.txt', 'utf8'));
r2.blocchi.forEach(b => console.log(b.minuti, b.titolo, b.varianti));
assert.equal(r2.blocchi[3].titolo, 'Zig Zag Difensivo (attacco allena la difesa)');
assert.equal(r2.blocchi[3].varianti.length, 1);
assert.equal(P.parseFileName('20261125 - Difesa su palla (close out) - 2026-11-25.pdf').title, 'Difesa su palla (close out)');
console.log('OK variabili');
