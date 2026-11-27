/* Disegni degli esercizi: ritaglio dai PDF fatti al PC e confronto tra disegni.
   Ogni disegno diventa una "firma": una griglia 40 x N con tre canali
   (tratti scuri, giocatori blu, giocatori/coni rossi-arancio). Dal confronto si toglie
   la media dei disegni con lo stesso formato di campo, così le linee del campo non contano. */
var Diagrams = (function () {
  'use strict';
  var W = 40;
  var TIME_RE = /\d{1,2}[:.]\d{2}\s*[–—-]\s*\d{1,2}[:.]\d{2}/;

  /* ---------- firma di un disegno ---------- */
  function signature(canvas) {
    var H = Math.max(8, Math.round(W * canvas.height / canvas.width));
    var c = document.createElement('canvas'); c.width = W * 4; c.height = H * 4;
    var x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.imageSmoothingQuality = 'high';
    x.drawImage(canvas, 0, 0, c.width, c.height);
    var d = x.getImageData(0, 0, c.width, c.height).data;
    var out = new Float32Array(3 * H * W);
    for (var py = 0; py < c.height; py++) for (var px = 0; px < c.width; px++) {
      var i = (py * c.width + px) * 4, r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
      var lum = .3 * r + .59 * g + .11 * b;
      var blue = Math.max(0, (b - r) - .15), red = Math.max(0, (r - b) - .15);
      var dark = Math.max(0, .6 - lum) * (1 - Math.min(1, blue * 3)) * (1 - Math.min(1, red * 3));
      var cell = ((py >> 2) * W + (px >> 2));
      out[cell] += dark / 16; out[H * W + cell] += blue * 2 / 16; out[2 * H * W + cell] += red * 2 / 16;
    }
    return { r: H, g: toHex(out) };
  }
  function toHex(arr) { var s = ''; for (var i = 0; i < arr.length; i++) { var v = Math.min(255, Math.round(arr[i] * 255)); s += (v < 16 ? '0' : '') + v.toString(16); } return s; }
  function fromHex(s) { var a = new Float32Array(s.length / 2); for (var i = 0; i < a.length; i++) a[i] = parseInt(s.substr(i * 2, 2), 16) / 255; return a; }

  /* ---------- confronto ---------- */
  var cache = {};
  /** Prepara i disegni per il confronto: media per formato di campo, sfocatura, versione specchiata. */
  function prepare(list) {
    cache = {};
    var sums = {}, counts = {};
    var prior = window.DIAGRAM_PRIOR || {};
    list.forEach(function (dg) {
      if (!dg || !dg.g) return;
      var v = fromHex(dg.g);
      if (!sums[dg.r]) { sums[dg.r] = new Float32Array(v.length); counts[dg.r] = 0; }
      for (var i = 0; i < v.length; i++) sums[dg.r][i] += v[i];
      counts[dg.r]++;
    });
    var means = {};
    Object.keys(sums).forEach(function (r) {
      var p = prior[r], n = counts[r], m = new Float32Array(sums[r].length), pv = p ? fromHex(p.m) : null, pn = p ? Math.min(p.n, 8) : 0;
      if (!pv && n < 4) { means[r] = null; return; }
      for (var i = 0; i < m.length; i++) m[i] = (sums[r][i] + (pv ? pv[i] * pn : 0)) / (n + pn);
      means[r] = m;
    });
    list.forEach(function (dg) {
      if (!dg || !dg.g || cache[dg.g]) return;
      var v = fromHex(dg.g), m = means[dg.r], H = dg.r;
      if (m) for (var i = 0; i < v.length; i++) v[i] -= m[i];
      var b = blur(v, H), f = flip(b, H);
      cache[dg.g] = { r: H, v: norm(b), f: norm(f) };
    });
  }
  function blur(v, H) {
    var out = new Float32Array(v.length), tmp = new Float32Array(v.length);
    for (var c = 0; c < 3; c++) {
      var o = c * H * W;
      for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
        var l = v[o + y * W + Math.max(0, x - 1)], m = v[o + y * W + x], r = v[o + y * W + Math.min(W - 1, x + 1)];
        tmp[o + y * W + x] = (l + 2 * m + r) / 4;
      }
      for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
        var u = tmp[o + Math.max(0, y - 1) * W + x], mm = tmp[o + y * W + x], dn = tmp[o + Math.min(H - 1, y + 1) * W + x];
        out[o + y * W + x] = (u + 2 * mm + dn) / 4;
      }
    }
    return out;
  }
  function flip(v, H) {
    var out = new Float32Array(v.length);
    for (var c = 0; c < 3; c++) for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var o = c * H * W + y * W;
      out[o + x] = v[o + W - 1 - x];
    }
    return out;
  }
  function norm(v) { var s = 0; for (var i = 0; i < v.length; i++) s += v[i] * v[i]; s = Math.sqrt(s) || 1; for (i = 0; i < v.length; i++) v[i] /= s; return v; }
  function dot(a, b) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }

  /** Somiglianza tra due disegni (0-1); anche con un disegno specchiato. null se i campi hanno formato diverso. */
  function similarity(d1, d2) {
    var a = cache[d1.g], b = cache[d2.g];
    if (!a || !b || a.r !== b.r) return null;
    if (d1.g === d2.g) return 1;
    return Math.max(0, dot(a.v, b.v), dot(a.v, b.f));
  }
  /** Somiglianza tra due esercizi: la coppia di disegni più simile. */
  function best(list1, list2) {
    var top = null;
    (list1 || []).forEach(function (a) {
      (list2 || []).forEach(function (b) {
        var s = similarity(a, b);
        if (s != null && (!top || s > top.s)) top = { s: s, a: a, b: b };
      });
    });
    return top;
  }
  function label(s) {
    if (s == null) return '';
    if (s >= .97) return 'Disegno uguale';
    if (s >= .8) return 'Disegno quasi uguale';
    if (s >= .6) return 'Disegno molto simile';
    if (s >= .4) return 'Disegno simile in parte';
    return 'Disegno diverso';
  }

  /* ---------- ritaglio dai PDF ---------- */
  function mul(m, n) {
    return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
      m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  }
  /** Immagini (disegni) e marcatori dei blocchi ("5′ 18:50 – 18:55") di un PDF, con le posizioni. */
  function layout(doc) {
    var OPS = pdfjsLib.OPS, pages = [];
    for (var p = 1; p <= doc.numPages; p++) pages.push(p);
    return pages.reduce(function (chain, pn) {
      return chain.then(function (acc) {
        return doc.getPage(pn).then(function (page) {
          var vp = page.getViewport({ scale: 1 });
          return Promise.all([page.getOperatorList(), page.getTextContent()]).then(function (res) {
            var ops = res[0], tc = res[1], ctm = [1, 0, 0, 1, 0, 0], st = [];
            for (var i = 0; i < ops.fnArray.length; i++) {
              var fn = ops.fnArray[i], args = ops.argsArray[i];
              if (fn === OPS.save) st.push(ctm.slice());
              else if (fn === OPS.restore) ctm = st.pop() || [1, 0, 0, 1, 0, 0];
              else if (fn === OPS.transform) ctm = mul(ctm, args);
              else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintJpegXObject) {
                var pts = [[0, 0], [1, 0], [0, 1], [1, 1]].map(function (q) { return [ctm[0] * q[0] + ctm[2] * q[1] + ctm[4], ctm[1] * q[0] + ctm[3] * q[1] + ctm[5]]; });
                var xs = pts.map(function (q) { return q[0]; }), ys = pts.map(function (q) { return q[1]; });
                var r = vp.convertToViewportRectangle([Math.min.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, xs), Math.max.apply(null, ys)]);
                var x0 = Math.min(r[0], r[2]), y0 = Math.min(r[1], r[3]), w = Math.abs(r[2] - r[0]), h = Math.abs(r[3] - r[1]);
                // icone piccole e disegni tagliati dal bordo della pagina non servono
                if (w < 40 || h < 30) continue;
                if (y0 < -1 || y0 + h > vp.height + 1 || x0 < -1 || x0 + w > vp.width + 1) continue;
                acc.images.push({ page: pn, x: x0, y: y0, w: w, h: h, key: pn * 10000 + y0 + h * .5 });
              }
            }
            tc.items.forEach(function (it) {
              if (!it.str || !TIME_RE.test(it.str)) return;
              var pt = vp.convertToViewportPoint(it.transform[4], it.transform[5]);
              acc.markers.push({ page: pn, y: pt[1] - (it.height || 10), key: pn * 10000 + pt[1] - (it.height || 10) });
            });
            return acc;
          });
        });
      });
    }, Promise.resolve({ images: [], markers: [] }));
  }
  function crop(doc, im, width) {
    return doc.getPage(im.page).then(function (page) {
      var scale = width / im.w, vp = page.getViewport({ scale: scale });
      var c = document.createElement('canvas'); c.width = Math.round(width); c.height = Math.round(im.h * scale);
      var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      return page.render({ canvasContext: x, viewport: vp, transform: [1, 0, 0, 1, -im.x * scale, -im.y * scale] }).promise.then(function () { return c; });
    });
  }
  /**
   * Disegni di ogni blocco della scaletta di un PDF.
   * nBlocks = numero di blocchi letti dal testo. save(base64Jpeg) -> nome del file salvato.
   * Risultato: array lungo nBlocks, ogni voce è un array di { s, r, g }.
   */
  function fromPdf(doc, nBlocks, save) {
    return layout(doc).then(function (L) {
      var marks = L.markers.slice(-nBlocks);
      var per = []; for (var i = 0; i < nBlocks; i++) per.push([]);
      if (!marks.length) return per;
      var chain = Promise.resolve();
      L.images.forEach(function (im) {
        var k = -1;
        for (var j = 0; j < marks.length; j++) if (marks[j].key <= im.key) k = j;
        if (k < 0) k = 0;
        k += nBlocks - marks.length;
        chain = chain.then(function () {
          return crop(doc, im, 360).then(function (c) {
            var sig = signature(c);
            var stored = save(c.toDataURL('image/jpeg', .82).split(',')[1]);
            if (!stored) return;
            var dg = { s: stored, r: sig.r, g: sig.g };
            per[k].push(dg);
            // lettura del disegno (giocatori, palla, frecce) alla misura del Creator: 680 px
            if (!window.DiagramRead) return;
            return crop(doc, im, 680).then(function (big) {
              try {
                var res = DiagramRead.read(big.getContext('2d').getImageData(0, 0, big.width, big.height));
                if (res) dg.l = res.testo;
              } catch (e) {}
            });
          });
        });
      });
      return chain.then(function () { return per; });
    });
  }

  return { fromPdf: fromPdf, prepare: prepare, similarity: similarity, best: best, label: label, signature: signature };
})();
