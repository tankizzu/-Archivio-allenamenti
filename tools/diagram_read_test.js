const { PNG } = require('pngjs');
const fs = require('fs');
global.window = undefined;
globalThis.COURT_MASK = (() => { const s = fs.readFileSync('../app/src/main/assets/www/court-mask.js', 'utf8'); return JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)); })();
try { const s = fs.readFileSync('../app/src/main/assets/www/diagram-digits.js', 'utf8'); globalThis.DIAGRAM_DIGITS = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)); } catch (e) {}
const DR = require('../app/src/main/assets/www/diagram-read.js');
function load(f) { const p = PNG.sync.read(fs.readFileSync(f)); return { width: p.width, height: p.height, data: p.data }; }
module.exports = { DR, load };
if (require.main === module) {
  const mode = process.argv[2];
  for (const f of process.argv.slice(3)) {
    const img = load(f);
    if (mode === 'digits') {
      const cls = DR._classify(img), w = img.width, h = img.height;
      for (const col of [2, 3]) {
        const big = DR._components(cls, w, h, v => v === col, 120).list;
        const small = DR._components(cls, w, h, v => v === col, 4).list.filter(c => c.n < 120 && c.x1 - c.x0 < 16 && c.y1 - c.y0 < 16);
        small.forEach(s => { if (big.some(b => s.cx > b.x0 - 2 && s.cx < b.x1 + 2 && s.cy > b.y0 - 2 && s.cy < b.y1 + 2)) { const g = DR._digitGrid(s, w); console.log(f, col, Math.round(s.cx), Math.round(s.cy), s.n, g.s, g.ar.toFixed(2)); } });
      }
    } else {
      const r = DR.read(img);
      console.log('==', f, r.campo, r.elements.map(e => e.t + (e.num || '') + '@' + Math.round(e.x) + ',' + Math.round(e.y)).join(' '));
      r.arrows.forEach(a => console.log('   ', a.k, Math.round(a.start.x) + ',' + Math.round(a.start.y), '->', Math.round(a.head.x) + ',' + Math.round(a.head.y), a.f ? 'dens=' + a.f.dens.toFixed(1) + ' ratio=' + a.f.ratio.toFixed(2) : ''));
      console.log(r.testo);
    }
  }
}
