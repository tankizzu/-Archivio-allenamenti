/* Lettura dei disegni del Creator Diagrammi (Basket Archive).
   Riconosce attaccanti (blu, col numero), difensori (rossi, D1-D5), palla, coni, coach (C)
   e le frecce dalla loro forma: palleggio (zig-zag), passaggio (tratteggiata),
   scivolamento (tratteggiata con puntini), tiro (continua con trattini), movimento (continua),
   blocco (continua con barra a T). Poi scrive una descrizione.
   Lavora su un'immagine larga 680 px (la misura del Creator): 40 px = 1 metro.
   Funziona nell'app e in Node (per le prove in tools/). */
(function (root) {
  'use strict';
  var W0 = 680, M = 40, PX = 40;

  /* ---------- pixel ---------- */
  function classify(img) {
    var w = img.width, h = img.height, d = img.data, n = w * h;
    var cls = new Uint8Array(n); // 0 bianco, 1 scuro, 2 blu, 3 rosso, 4 arancio, 5 verde
    for (var i = 0; i < n; i++) {
      var r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], a = d[i * 4 + 3];
      if (a < 128) continue;
      var mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx - mn, lum = .3 * r + .59 * g + .11 * b;
      if (b - r > 45 && b > 90) cls[i] = 2;
      else if (r - g > 90 && r > 140 && g < 110) cls[i] = 3;
      else if (r > 190 && g > 105 && g < 175 && b < 100) cls[i] = 4;
      else if (g - r > 35 && g - b > 25 && g > 90) cls[i] = 5;
      else if (lum < 120 && sat < 50) cls[i] = 1;
    }
    return cls;
  }
  /** Componenti connesse dei pixel con un certo valore (8 vicini). */
  function components(mask, w, h, test, minArea) {
    var lab = new Int32Array(w * h).fill(-1), out = [], stack = [];
    for (var p = 0; p < w * h; p++) {
      if (lab[p] >= 0 || !test(mask[p], p)) continue;
      var c = { px: [], x0: 1e9, y0: 1e9, x1: -1, y1: -1, sx: 0, sy: 0 }, id = out.length;
      lab[p] = id; stack.push(p);
      while (stack.length) {
        var q = stack.pop(), x = q % w, y = (q - x) / w;
        c.px.push(q); c.sx += x; c.sy += y;
        if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
        for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
          var nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          var r2 = ny * w + nx; if (lab[r2] < 0 && test(mask[r2], r2)) { lab[r2] = id; stack.push(r2); }
        }
      }
      c.n = c.px.length; c.cx = c.sx / c.n; c.cy = c.sy / c.n; c.id = id;
      out.push(c);
    }
    return { list: out.filter(function (c) { return c.n >= (minArea || 1); }), lab: lab };
  }

  /* ---------- campo ---------- */
  function courtMask(w, h) {
    var cm = (root.COURT_MASK || {}), rowsKey = h >= 1100 ? '1200' : '640', rows = cm[rowsKey];
    var m = new Uint8Array(w * h);
    if (!rows) return { m: m, full: rowsKey === '1200', H: rowsKey === '1200' ? 1200 : 640 };
    for (var y = 0; y < Math.min(h, rows.length); y++) {
      var seg = rows[y];
      for (var k = 0; k < seg.length; k += 2) for (var x = seg[k]; x < seg[k] + seg[k + 1] && x < w; x++) m[y * w + x] = 1;
    }
    // un pixel di margine: le linee del campo disegnate e quelle salvate non coincidono sempre al pixel
    var d = new Uint8Array(w * h);
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
      var p = y * w + x;
      if (m[p] || m[p - 1] || m[p + 1] || m[p - w] || m[p + w]) d[p] = 1;
    }
    return { m: d, full: rowsKey === '1200', H: rowsKey === '1200' ? 1200 : 640 };
  }

  /* ---------- cifre ---------- */
  // Le cifre del Creator, ridotte a una griglia 5 x 7 (ricavate dai disegni veri)
  var DIGITS = root.DIAGRAM_DIGITS || {};
  function digitGrid(c, w) {
    var gw = 5, gh = 7, cnt = new Float32Array(gw * gh), bw = c.x1 - c.x0 + 1, bh = c.y1 - c.y0 + 1;
    c.px.forEach(function (p) {
      var x = p % w, y = (p - x) / w;
      var gx = Math.min(gw - 1, Math.floor((x - c.x0) / bw * gw)), gy = Math.min(gh - 1, Math.floor((y - c.y0) / bh * gh));
      cnt[gy * gw + gx]++;
    });
    var cell = (bw * bh) / (gw * gh), s = '';
    for (var i = 0; i < cnt.length; i++) s += cnt[i] / cell > .35 ? '1' : '0';
    return { s: s, ar: bw / bh };
  }
  function readDigit(c, w) {
    var g = digitGrid(c, w), best = null, bd = 1e9;
    if (g.ar < .45) return '1';
    Object.keys(DIGITS).forEach(function (k) {
      var t = DIGITS[k], dd = 0;
      for (var i = 0; i < t.length; i++) if (t[i] !== g.s[i]) dd++;
      if (dd < bd) { bd = dd; best = k; }
    });
    return best ? best.charAt(0) : '?';
  }

  /* ---------- elementi ---------- */
  function findElements(cls, w, h) {
    var els = [];
    // attaccanti e difensori: simbolo colorato con un cerchio bianco e il numero dentro
    [[2, 'att'], [3, 'dif']].forEach(function (pair) {
      var col = pair[0];
      var big = components(cls, w, h, function (v) { return v === col; }, 120).list;
      var small = components(cls, w, h, function (v) { return v === col; }, 4).list.filter(function (c) { return c.n < 120 && (c.x1 - c.x0) < 16 && (c.y1 - c.y0) < 16; });
      big.forEach(function (b) {
        // cifre dentro il simbolo
        var ins = small.filter(function (s) { return s.cx > b.x0 - 2 && s.cx < b.x1 + 2 && s.cy > b.y0 - 2 && s.cy < b.y1 + 2; });
        var x, y, num = '';
        if (ins.length) {
          ins.sort(function (a, c) { return a.cx - c.cx; });
          var gx = 0, gy = 0; ins.forEach(function (s) { gx += s.cx; gy += s.cy; });
          x = gx / ins.length; y = gy / ins.length;
          var dg = ins[ins.length - 1];               // per i difensori "D3": la cifra è l'ultima
          num = readDigit(dg, w);
        } else { x = b.cx; y = b.cy; }
        els.push({ t: pair[1], num: num, x: x, y: y, size: Math.max(b.x1 - b.x0, b.y1 - b.y0) });
      });
    });
    // palla (arancio diviso dalle cuciture) e coni (triangoli arancio)
    var or = components(cls, w, h, function (v) { return v === 4; }, 6).list, used = {};
    or.forEach(function (c, i) {
      if (used[i]) return;
      var grp = [c]; used[i] = 1;
      or.forEach(function (d, j) { if (!used[j] && Math.abs(d.cx - c.cx) < 14 && Math.abs(d.cy - c.cy) < 14) { grp.push(d); used[j] = 1; } });
      var n = 0, sx = 0, sy = 0, x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
      grp.forEach(function (g) { n += g.n; sx += g.sx; sy += g.sy; x0 = Math.min(x0, g.x0); x1 = Math.max(x1, g.x1); y0 = Math.min(y0, g.y0); y1 = Math.max(y1, g.y1); });
      if (n < 40) return;
      var fill = n / ((x1 - x0 + 1) * (y1 - y0 + 1));
      // la palla ha le cuciture (più pezzi) ed è tonda; il cono è un pezzo solo, a triangolo
      var t = grp.length >= 2 || fill > .62 ? 'palla' : 'cono';
      els.push({ t: t, x: sx / n, y: sy / n });
    });
    // coach: quadrato verde con la C
    components(cls, w, h, function (v) { return v === 5; }, 60).list.forEach(function (c) { els.push({ t: 'coach', x: c.cx, y: c.cy }); });
    return els;
  }

  /* ---------- frecce ---------- */
  function arrowInk(cls, w, h, court, els) {
    var ink = new Uint8Array(w * h), p, x, y;
    for (p = 0; p < w * h; p++) if (cls[p] === 1 && !court.m[p]) ink[p] = 1;
    // le frecce che attraversano una linea del campo restano interrotte: ricucio i buchi piccoli
    var add = [];
    for (y = 4; y < h - 4; y++) for (x = 4; x < w - 4; x++) {
      p = y * w + x; if (ink[p] || !court.m[p] || cls[p] !== 1) continue;
      for (var k = 2; k <= 4; k++) {
        if ((ink[p - k] && ink[p + k]) || (ink[p - k * w] && ink[p + k * w]) || (ink[p - k * w - k] && ink[p + k * w + k]) || (ink[p - k * w + k] && ink[p + k * w - k])) { add.push(p); break; }
      }
    }
    add.forEach(function (q) { ink[q] = 1; });
    // via i pixel scuri dentro o attaccati agli elementi (bordi, cuciture della palla, lettere)
    els.forEach(function (e) {
      // i giocatori e il coach sono colorati: tolgo solo la palla (cuciture scure) e il cono (bordo)
      if (e.t !== 'palla' && e.t !== 'cono') return;
      var r = e.t === 'palla' ? 14 : 13;
      for (var yy = Math.max(0, Math.round(e.y - r)); yy <= Math.min(h - 1, Math.round(e.y + r)); yy++)
        for (var xx = Math.max(0, Math.round(e.x - r)); xx <= Math.min(w - 1, Math.round(e.x + r)); xx++)
          if ((xx - e.x) * (xx - e.x) + (yy - e.y) * (yy - e.y) <= r * r) ink[yy * w + xx] = 0;
    });
    for (y = court.H; y < h; y++) for (x = 0; x < w; x++) ink[y * w + x] = 0;
    return ink;
  }
  function erode(m, w, h) {
    var o = new Uint8Array(w * h);
    for (var y = 1; y < h - 1; y++) for (var x = 1; x < w - 1; x++) {
      var p = y * w + x;
      if (m[p] && m[p - 1] && m[p + 1] && m[p - w] && m[p + w] && m[p - w - 1] && m[p - w + 1] && m[p + w - 1] && m[p + w + 1]) o[p] = 1;
    }
    return o;
  }
  function density(ink, w, h, x, y, r) {
    var n = 0;
    for (var yy = y - r; yy <= y + r; yy++) for (var xx = x - r; xx <= x + r; xx++)
      if (xx >= 0 && yy >= 0 && xx < w && yy < h && ink[yy * w + xx]) n++;
    return n;
  }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function pxy(p, w) { var x = p % w; return { x: x, y: (p - x) / w }; }
  /** I due estremi di un tratto (anche curvo): il punto più lontano dal centro e il più lontano da quello. */
  function ends(c, w) {
    var a = null, bd = -1, b = null;
    c.px.forEach(function (p) { var q = pxy(p, w), d = (q.x - c.cx) * (q.x - c.cx) + (q.y - c.cy) * (q.y - c.cy); if (d > bd) { bd = d; a = q; } });
    bd = -1;
    c.px.forEach(function (p) { var q = pxy(p, w), d = (q.x - a.x) * (q.x - a.x) + (q.y - a.y) * (q.y - a.y); if (d > bd) { bd = d; b = q; } });
    return [a, b];
  }
  function nearestPx(c, w, pt) {
    var best = null, bd = 1e9;
    c.px.forEach(function (p) { var q = pxy(p, w), d = Math.hypot(q.x - pt.x, q.y - pt.y); if (d < bd) { bd = d; best = q; } });
    return { p: best, d: bd };
  }

  /** Barra a T in fondo alla linea: inchiostro di traverso su entrambi i lati dell'estremo. */
  function isTBar(ink, w, h, end, other) {
    var dx = end.x - other.x, dy = end.y - other.y, l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    var px = -dy, py = dx, hit = 0;
    [-1, 1].forEach(function (side) {
      for (var t = 6; t <= 11; t++) for (var o = -3; o <= 1; o++) {
        var x = Math.round(end.x + px * t * side + dx * o), y = Math.round(end.y + py * t * side + dy * o);
        if (x >= 0 && y >= 0 && x < w && y < h && ink[y * w + x]) { hit++; return; }
      }
    });
    return hit === 2;
  }
  function findArrows(ink, w, h) {
    // punte: triangoli pieni, l'unica parte spessa almeno 5 px (le linee sono di 3)
    var core = erode(erode(ink, w, h), w, h);
    var heads = components(core, w, h, function (v) { return v === 1; }, 2).list.map(function (c) { return { x: c.cx, y: c.cy, n: c.n }; });
    // tolgo le punte: restano i tratti
    var strokes = ink.slice();
    heads.forEach(function (hd) {
      for (var y = Math.round(hd.y - 8); y <= Math.round(hd.y + 8); y++) for (var x = Math.round(hd.x - 8); x <= Math.round(hd.x + 8); x++)
        if (x >= 0 && y >= 0 && x < w && y < h && Math.hypot(x - hd.x, y - hd.y) <= 8) strokes[y * w + x] = 0;
    });
    var pieces = components(strokes, w, h, function (v) { return v === 1; }, 4).list;
    pieces.forEach(function (c) {
      var e = ends(c, w); c.e = e; c.len = Math.max(1, dist(e[0], e[1]));
      var s = 0, k = 0;
      for (var i = 0; i < c.px.length; i += 2) { var q = pxy(c.px[i], w); s += density(strokes, w, h, q.x, q.y, 4); k++; }
      c.dens = s / k;
      c.kind = c.n <= 12 ? 'punto' : c.n < 70 && c.len < 20 ? 'trattino' : (c.dens >= 28.3 || c.n / c.len >= 3.6) ? 'zigzag' : 'linea';
    });
    var used = {}, arrows = [];
    function attach(pt, maxD, filter) {
      var best = null, bd = maxD;
      pieces.forEach(function (c) {
        if (used[c.id] || (filter && !filter(c))) return;
        // i pezzi si agganciano con un estremo, non con il centro
        var d = Math.min(dist(c.e[0], pt), dist(c.e[1], pt));
        if (c.kind === 'zigzag' || c.kind === 'linea') d = Math.min(d, nearestPx(c, w, pt).d + 4);
        if (d < bd) { bd = d; best = c; }
      });
      return best;
    }
    function farEnd(c, pt) { return dist(c.e[0], pt) > dist(c.e[1], pt) ? c.e[0] : c.e[1]; }
    heads.forEach(function (hd) {
      var first = attach(hd, 16);
      if (!first) return;
      used[first.id] = 1;
      var arrow = { head: { x: hd.x, y: hd.y } }, end = farEnd(first, hd), guard = 0;
      if (first.kind === 'trattino' || first.kind === 'punto') {
        var dots = first.kind === 'punto' ? 1 : 0, dashes = first.kind === 'trattino' ? 1 : 0, prev = hd;
        while (guard++ < 80) {
          var nx = attach(end, 15, function (c) { return c.kind === 'trattino' || c.kind === 'punto'; });
          if (!nx) break;
          used[nx.id] = 1; if (nx.kind === 'punto') dots++; else dashes++;
          end = farEnd(nx, end);
        }
        arrow.k = dots >= 2 && dots * 2 >= dashes ? 'scivolamento' : 'passaggio';
      } else {
        var zig = first.kind === 'zigzag' ? first.n : 0, tot = first.n;
        // il tratto può essere spezzato (incroci con il campo o con altre frecce): continuo nella stessa direzione
        while (guard++ < 10) {
          var nx2 = attach(end, 9, function (c) { return c.kind === 'zigzag' || c.kind === 'linea'; });
          if (!nx2) break;
          used[nx2.id] = 1; tot += nx2.n; if (nx2.kind === 'zigzag') zig += nx2.n;
          end = farEnd(nx2, end);
        }
        arrow.k = zig > tot * .5 ? 'palleggio' : 'movimento';
      }
      arrow.start = end;
      if (dist(arrow.start, arrow.head) > 18) arrows.push(arrow);
    });
    // tratti lunghi senza punta: blocco (barra a T in fondo) oppure palleggio senza punta visibile
    pieces.forEach(function (c) {
      if (used[c.id] || c.len < 45 || c.kind === 'trattino' || c.kind === 'punto') return;
      used[c.id] = 1;
      var a = c.e[0], b = c.e[1], da = density(strokes, w, h, a.x, a.y, 7), db = density(strokes, w, h, b.x, b.y, 7);
      if (c.kind === 'zigzag') {
        // palleggio "andata e ritorno": i due estremi vicini e un vertice lontano
        var apex = null, ad = -1;
        c.px.forEach(function (p) { var q = pxy(p, w), d = dist(q, a) + dist(q, b); if (d > ad) { ad = d; apex = q; } });
        if (dist(a, b) < .6 * Math.max(dist(apex, a), dist(apex, b))) arrows.push({ k: 'palleggio', start: a, head: apex, back: true, noHead: true });
        else arrows.push({ k: 'palleggio', start: a, head: b, noHead: true });
      }
      else {
        var tEnd = da > db ? a : b, sEnd = tEnd === a ? b : a;
        arrows.push({ k: isTBar(strokes, w, h, tEnd, sEnd) ? 'blocco' : 'movimento', start: sEnd, head: tEnd, noHead: true });
      }
    });
    arrows.debug = { heads: heads, pieces: pieces.map(function (c) { return { kind: c.kind, n: c.n, dens: +c.dens.toFixed(1), len: Math.round(c.len), e: c.e, used: !!used[c.id] }; }) };
    return arrows;
  }

  /* ---------- posizioni sul campo ---------- */
  function zone(x, y, court) {
    var X = (x - M) / PX, Y = (y - M) / PX, where = '';
    if (court.full) {
      if (Y > 14) { Y = 28 - Y; where = ' (metà campo in basso)'; } else where = ' (metà campo in alto)';
      if (Math.abs(Y - 14) < 1.2 || Y > 12.8) return 'a metà campo';
    }
    var side = X < 7.5 ? 'sinistra' : 'destra', sideM = X < 7.5 ? 'sinistro' : 'destro', dx = X - 7.5, dy = Y - 1.575, d = Math.hypot(dx, dy);
    var name;
    if (Y < .7) name = 'sulla linea di fondo, lato ' + sideM;
    else if (X < .6 || X > 14.4) name = (Y < 3.4 ? 'angolo ' + sideM : Y > 9 ? 'sulla linea laterale ' + side + ', verso metà campo' : 'sulla linea laterale ' + side);
    else if (Y > 11) name = 'verso metà campo';
    else if (d < 1.6) name = 'sotto canestro';
    else if (Math.abs(dx) <= 2.45 && Y <= 5.8 + .3) {
      if (Y > 4.8 && Math.abs(dx) > 1.6) name = 'gomito ' + sideM;
      else if (Y > 4.8) name = 'lunetta';
      else if (Y < 3.4) name = 'post basso ' + sideM;
      else name = 'in area, lato ' + sideM;
    } else if (Math.abs(dx) <= 3.3 && Math.abs(Y - 5.8) < 1.3) name = 'gomito ' + sideM;
    else if ((Y < 3 && (X < 1 || X > 14)) || (Y < 3.4 && d > 6.4)) name = 'angolo ' + sideM;
    else if (d > 6.4) name = Math.abs(dx) < 2.4 ? 'punta' : Y < 5.5 ? 'ala bassa ' + side : 'ala ' + side;
    else if (Math.abs(dx) < 2.4 && Y > 7) name = 'centro, dentro la linea da tre';
    else name = 'media distanza ' + side;
    return name + where;
  }
  /** "ala destra" -> "l'ala destra" (per "verso ..."). */
  function art(z) {
    if (/^sotto canestro/.test(z)) return 'il canestro' + z.slice(14);
    if (/^(angolo|ala|area|in area)/.test(z)) return "l'" + z.replace(/^in area, lato/, 'area, lato');
    if (/^(punta|lunetta|media distanza)/.test(z)) return 'la ' + z;
    if (/^(gomito|post|centro)/.test(z)) return 'il ' + z;
    if (/^verso /.test(z)) return z.slice(6);
    if (/^sulla /.test(z)) return 'la ' + z.slice(6);
    return z;
  }
  function inZone(z) {
    if (/^sotto canestro/.test(z)) return z;
    if (/^verso metà campo/.test(z)) return 'verso metà campo' + z.slice(16);
    if (/^a metà campo/.test(z)) return z;
    if (/^in area/.test(z)) return z;
    if (/^sulla /.test(z)) return z;
    if (/^punta/.test(z)) return 'in ' + z;
    if (/^(lunetta)/.test(z)) return 'in ' + z;
    return /^(angolo|ala|gomito|post|media|centro)/.test(z) ? (/^(gomito|post|centro)/.test(z) ? 'al ' : /^angolo/.test(z) ? "nell'" : /^ala/.test(z) ? 'in ' : 'a ') + z : z;
  }
  function da(z) { return z.replace(/^il /, 'Dal ').replace(/^la /, 'Dalla ').replace(/^l'/, "Dall'").replace(/^(?!Dal|Dalla|Dall')/, 'Da '); }
  function nearestEl(p, els, maxD, filter) {
    var best = null, bd = maxD;
    els.forEach(function (e) { if (filter && !filter(e)) return; var d = dist(p, e); if (d < bd) { bd = d; best = e; } });
    return best;
  }

  /* ---------- descrizione ---------- */
  function who(e) {
    if (!e) return '';
    if (e.t === 'att') return e.num ? e.num : 'l\'attaccante';
    if (e.t === 'dif') return 'D' + (e.num || '');
    if (e.t === 'coach') return 'il coach';
    if (e.t === 'cono') return 'il cono';
    return 'la palla';
  }
  function describe(res, court) {
    var els = res.elements, out = [];
    var att = els.filter(function (e) { return e.t === 'att'; }).sort(function (a, b) { return (a.num || '9') < (b.num || '9') ? -1 : 1; });
    var dif = els.filter(function (e) { return e.t === 'dif'; }).sort(function (a, b) { return (a.num || '9') < (b.num || '9') ? -1 : 1; });
    var balls = els.filter(function (e) { return e.t === 'palla'; }), cones = els.filter(function (e) { return e.t === 'cono'; });
    var coach = els.filter(function (e) { return e.t === 'coach'; });
    balls.forEach(function (b) { var o = nearestEl(b, els, 34, function (e) { return e.t === 'att' || e.t === 'dif' || e.t === 'coach'; }); if (o) o.palla = true; });
    var pos = [];
    att.forEach(function (e) { pos.push((e.num || 'un attaccante') + ' ' + inZone(zone(e.x, e.y, court)) + (e.palla ? ' con la palla' : '')); });
    if (att.length) out.push(att.length + (att.length === 1 ? ' attaccante: ' : ' attaccanti: ') + pos.join('; ') + '.');
    if (dif.length) out.push(dif.length + (dif.length === 1 ? ' difensore: ' : ' difensori: ') + dif.map(function (e) { return 'D' + (e.num || '?') + ' ' + inZone(zone(e.x, e.y, court)); }).join('; ') + '.');
    coach.forEach(function (e) { out.push('Coach ' + inZone(zone(e.x, e.y, court)) + (e.palla ? ', con la palla' : '') + '.'); });
    var freeBalls = balls.filter(function (b) { return !nearestEl(b, els, 34, function (e) { return e.t === 'att' || e.t === 'dif' || e.t === 'coach'; }); });
    if (freeBalls.length) out.push((freeBalls.length === 1 ? 'Una palla ' : freeBalls.length + ' palloni: ') + freeBalls.map(function (b) { return inZone(zone(b.x, b.y, court)); }).join(', ') + '.');
    if (cones.length) out.push((cones.length === 1 ? 'Un cono ' : cones.length + ' coni: ') + cones.map(function (b) { return inZone(zone(b.x, b.y, court)); }).join(', ') + '.');

    var basket = { x: 340, y: M + 1.575 * PX }, baskets = court.full ? [basket, { x: 340, y: M + (28 - 1.575) * PX }] : [basket];
    var acts = res.arrows.map(function (a) {
      var actor = nearestEl(a.start, els, 46, function (e) { return e.t === 'att' || e.t === 'dif'; }) || nearestEl(a.start, els, 46, function (e) { return e.t === 'coach'; }) ||
        nearestEl(a.start, els, 70, function (e) { return e.t === 'att' || e.t === 'dif' || e.t === 'coach'; });
      var target = nearestEl(a.head, els, a.k === 'passaggio' ? 58 : 40, function (e) { return e !== actor && (e.t === 'att' || e.t === 'dif' || e.t === 'coach'); });
      var toBasket = baskets.some(function (b) { return dist(a.head, b) < 40; });
      var where = toBasket ? 'verso il canestro' : 'verso ' + art(zone(a.head.x, a.head.y, court));
      if (a.back) where += ' e torna indietro';
      if (!actor && dist(a.start, baskets[0]) < 45) A = 'Da sotto canestro,';
      var A = actor ? who(actor) : da(art(zone(a.start.x, a.start.y, court))) + ',';
      var s, nh = a.noHead && !a.back ? ' (verso da controllare)' : '';
      switch (a.k) {
        case 'passaggio': s = (actor ? A + ' passa ' : A + ' passaggio ') + (target ? (target.t === 'coach' ? 'al coach' : 'a ' + who(target)) : where); break;
        case 'palleggio': s = (actor ? A + ' palleggia ' : A + ' palleggio ') + where + nh; break;
        case 'tiro': s = actor ? A + ' tira' : 'Tiro ' + where; break;
        case 'scivolamento': s = (actor ? A + ' scivola ' : A + ' scivolamento ') + where; break;
        case 'blocco': s = (actor ? A + ' va a bloccare ' : A + ' blocco ') + (target ? (target.t === 'coach' ? 'per il coach' : 'per ' + who(target)) : inZone(zone(a.head.x, a.head.y, court))); break;
        case 'linea': s = (actor ? A + ' si muove ' : A + ' movimento ') + where; break;
        default: s = (actor ? A + (toBasket ? ' taglia ' : ' si muove ') : A + ' movimento ') + where + nh;
      }
      // sicura solo se la freccia ha la punta e parte da un giocatore (o dal coach)
      var sure = !!actor && !a.noHead && dist(a.start, actor) < 40;
      return { s: s.charAt(0).toUpperCase() + s.slice(1), actor: actor, target: target, k: a.k, sure: sure };
    });
    var unsure = acts.filter(function (x) { return !x.sure; }).length;
    acts = acts.filter(function (x) { return x.sure; });
    // la stessa azione letta due volte (due punte vicine) conta una volta
    var seen = {}; acts = acts.filter(function (x) { if (seen[x.s]) return false; seen[x.s] = 1; return true; });
    // ordine: chi ha la palla per primo, poi la catena dei passaggi; poi i movimenti senza palla
    var ordered = [], left = acts.slice(), holder = els.filter(function (e) { return e.palla && e.t !== 'palla'; })[0] || null, guard = 0;
    while (holder && guard++ < 20) {
      var mine = left.filter(function (x) { return x.actor === holder; });
      if (!mine.length) break;
      mine.sort(function (a, b) { return (a.k === 'passaggio') - (b.k === 'passaggio'); });
      mine.forEach(function (x) { ordered.push(x); left.splice(left.indexOf(x), 1); });
      var pass = mine.filter(function (x) { return x.k === 'passaggio' && x.target; })[0];
      holder = pass ? pass.target : null;
    }
    ordered = ordered.concat(left);
    if (ordered.length) out.push('Azioni: ' + ordered.map(function (x) { return x.s; }).join('. ') + '.');
    if (unsure) out.push('(' + unsure + (unsure === 1 ? ' altra freccia non letta' : ' altre frecce non lette') + ' con sicurezza)');
    return out.join('\n');
  }

  function read(img) {
    var w = img.width, h = img.height;
    if (Math.abs(w - W0) > 2) return null;
    var cls = classify(img), court = courtMask(w, h), els = findElements(cls, w, h);
    var ink = arrowInk(cls, w, h, court, els);
    var arrows = findArrows(ink, w, h);
    var res = { campo: court.full ? 'intero' : 'metà', elements: els, arrows: arrows, debug: arrows.debug };
    res.testo = describe(res, court);
    return res;
  }
  var api = { read: read, zone: zone, _digitGrid: digitGrid, _components: components, _classify: classify };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DiagramRead = api;
})(typeof window !== 'undefined' ? window : globalThis);
