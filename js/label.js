// Acha a etiqueta amarela na imagem, endireita e separa as linhas de texto.
// Só contas sobre os pixels: roda no próprio celular, sem IA.
// Imagens aqui são { data: RGBA, width, height } (o mesmo formato de ImageData).

const isYellow = (r, g, b) => {
  const max = Math.max(r, g, b);
  return max > 70 && (Math.min(r, g) - b) > 0.28 * max && g > 0.74 * r && g < 1.15 * r;
};

/** Agrupa pixels vizinhos. Retorna [{ x0, y0, x1, y1, area, id }] e o mapa de grupos. */
export function components(mask, w, h) {
  const map = new Int32Array(w * h);
  const stack = new Int32Array(w * h);
  const list = [];
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || map[s]) continue;
    const id = list.length + 1;
    const c = { id, x0: w, y0: h, x1: 0, y1: 0, area: 0 };
    let n = 0; stack[n++] = s; map[s] = id;
    while (n) {
      const p = stack[--n]; const x = p % w, y = (p - x) / w;
      c.area++;
      if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x;
      if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if (mask[q] && !map[q]) { map[q] = id; stack[n++] = q; }
      }
    }
    list.push(c);
  }
  return { list, map };
}

/** Reta v = a*t + b que ignora pontos fora do padrão (borda rasgada, reflexo). */
function fitLine(pts) {
  let use = pts, a = 0, b = 0;
  for (let pass = 0; pass < 6; pass++) {
    let st = 0, sv = 0, stt = 0, stv = 0; const n = use.length;
    for (const [t, v] of use) { st += t; sv += v; stt += t * t; stv += t * v; }
    const den = n * stt - st * st;
    a = den ? (n * stv - st * sv) / den : 0; b = (sv - a * st) / n;
    const errs = pts.map(([t, v]) => Math.abs(v - a * t - b));
    const lim = Math.max(1, [...errs].sort((x, y) => x - y)[Math.floor(errs.length * 0.6)]);
    use = pts.filter((_, i) => errs[i] <= lim);
  }
  return { a, b };
}

/** Procura a etiqueta amarela mais central. Retorna os 4 cantos (sup. esq., sup. dir., inf. dir., inf. esq.) ou null. */
export function findLabel(img) {
  const step = Math.max(1, Math.round(img.width / 360));
  const w = Math.floor(img.width / step), h = Math.floor(img.height / step);
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * step * img.width + x * step) * 4;
    if (isYellow(img.data[i], img.data[i + 1], img.data[i + 2])) mask[y * w + x] = 1;
  }
  const { list, map } = components(mask, w, h);
  let best = null, bestScore = 0;
  for (const c of list) {
    const cw = c.x1 - c.x0 + 1, ch = c.y1 - c.y0 + 1;
    if (c.area < w * h * 0.012 || cw < w * 0.2 || ch < h * 0.035 || cw < ch * 0.8) continue;
    const left = [], right = [], top = [], bottom = [];
    for (let x = c.x0 + Math.round(cw * 0.1); x <= c.x1 - cw * 0.1; x++) {
      let a = c.y0, b = c.y1;
      while (a < b && map[a * w + x] !== c.id) a++;
      while (b > a && map[b * w + x] !== c.id) b--;
      top.push([x, a]); bottom.push([x, b]);
    }
    const T = fitLine(top), B = fitLine(bottom);
    // Bordas dos lados: procura andando paralelo às bordas de cima e de baixo, para funcionar com a etiqueta torta
    for (let f = 0.12; f <= 0.88; f += 0.02) {
      const at = (x) => { const y = Math.round((T.a * x + T.b) * (1 - f) + (B.a * x + B.b) * f); return y >= 0 && y < h && map[y * w + x] === c.id ? y : -1; };
      let a = c.x0, b = c.x1;
      while (a < b && at(a) < 0) a++;
      while (b > a && at(b) < 0) b--;
      if (a < b) { left.push([at(a), a]); right.push([at(b), b]); }
    }
    if (left.length < 5) continue;
    const L = fitLine(left), R = fitLine(right);
    // x = a1*y + b1 cruzando y = a2*x + b2
    const cross = (v, hz) => { const y = (hz.a * v.b + hz.b) / (1 - hz.a * v.a); return [v.a * y + v.b, y]; };
    const q = [cross(L, T), cross(R, T), cross(R, B), cross(L, B)];
    let area = 0;
    for (let i = 0; i < 4; i++) { const [x1, y1] = q[i], [x2, y2] = q[(i + 1) % 4]; area += x1 * y2 - x2 * y1; }
    area /= 2;
    const fill = c.area / area;
    if (!(fill > 0.55 && fill < 1.25)) continue; // não tem forma de etiqueta
    // A moldura da tela fica um pouco acima do meio
    const cx = (c.x0 + c.x1) / 2 / w - 0.5, cy = (c.y0 + c.y1) / 2 / h - 0.45;
    const edge = c.x0 <= 1 || c.x1 >= w - 2 || c.y0 <= 1 || c.y1 >= h - 2;
    const score = area * Math.max(0.05, 1 - 1.6 * Math.hypot(cx, cy)) * (edge ? 0.25 : 1);
    if (score > bestScore) { bestScore = score; best = q; }
  }
  return best && best.map(([x, y]) => [x * step, y * step]);
}

/** Coeficientes que levam o quadrado unitário (u, v) aos 4 cantos na foto. */
function squareToQuad([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / den, k = (dx1 * sy - sx * dy1) / den;
  return [x1 - x0 + g * x1, x3 - x0 + k * x3, x0, y1 - y0 + g * y1, y3 - y0 + k * y3, y0, g, k];
}

/** Etiqueta de frente, em cinza (0 = tinta, 255 = papel), com a sombra e o brilho compensados. */
export function straighten(img, quad, width = 1400) {
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const qw = (dist(quad[0], quad[1]) + dist(quad[3], quad[2])) / 2;
  const qh = (dist(quad[0], quad[3]) + dist(quad[1], quad[2])) / 2;
  const height = Math.round(width * qh / qw);
  const m = squareToQuad(quad);
  const g = new Float32Array(width * height);
  const lum = (x, y) => { const i = (y * img.width + x) * 4; return img.data[i + 1]; }; // só o verde: amarelo e branco ficam claros, preto e vermelho ficam escuros
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const u = x / width, v = y / height, d = m[6] * u + m[7] * v + 1;
    const sx = Math.min(img.width - 1.001, Math.max(0, (m[0] * u + m[1] * v + m[2]) / d));
    const sy = Math.min(img.height - 1.001, Math.max(0, (m[3] * u + m[4] * v + m[5]) / d));
    const ix = Math.floor(sx), iy = Math.floor(sy), fx = sx - ix, fy = sy - iy;
    const x2 = Math.min(img.width - 1, ix + 1), y2 = Math.min(img.height - 1, iy + 1);
    g[y * width + x] = (lum(ix, iy) * (1 - fx) + lum(x2, iy) * fx) * (1 - fy) + (lum(ix, y2) * (1 - fx) + lum(x2, y2) * fx) * fy;
  }
  // Cor do papel em cada região: o ponto mais claro da vizinhança, suavizado
  const bs = 20, bw = Math.ceil(width / bs), bh = Math.ceil(height / bs);
  let bg = new Float32Array(bw * bh);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const b = Math.floor(y / bs) * bw + Math.floor(x / bs); if (g[y * width + x] > bg[b]) bg[b] = g[y * width + x];
  }
  const around = (src, r, fn) => src.map((_, i) => {
    const x = i % bw, y = (i - x) / bw; const vals = [];
    for (let yy = Math.max(0, y - r); yy <= Math.min(bh - 1, y + r); yy++) for (let xx = Math.max(0, x - r); xx <= Math.min(bw - 1, x + r); xx++) vals.push(src[yy * bw + xx]);
    return fn(vals);
  });
  bg = around(bg, 2, (v) => v.sort((a, b) => a - b)[Math.floor(v.length * 0.7)]);
  bg = around(bg, 1, (v) => v.reduce((s, n) => s + n, 0) / v.length);
  const hist = new Uint32Array(256);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x;
    g[i] /= Math.max(1, bg[Math.floor(y / bs) * bw + Math.floor(x / bs)]);
    hist[Math.min(255, Math.round(g[i] * 255))]++;
  }
  // Tinta: o tom dos 2% de pontos mais escuros (preta em etiquetas, vermelha em cartazes)
  let ink = 0, count = 0;
  while (count < width * height * 0.02) count += hist[ink++];
  ink = Math.min(0.62, Math.max(0.2, ink / 255));
  const gray = new Uint8ClampedArray(width * height);
  for (let i = 0; i < gray.length; i++) gray[i] = (g[i] - ink) / (0.86 - ink) * 255;
  return { gray, width, height };
}

/** Área logo acima da etiqueta (em cartazes, o nome do produto fica fora da faixa amarela). */
export function areaAbove([a, b, c, d], times = 1.3) {
  const ux = b[0] - a[0], uy = b[1] - a[1], len = Math.hypot(ux, uy);
  const high = times * (Math.hypot(d[0] - a[0], d[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1])) / 2;
  const at = (u, v) => [a[0] + ux * u + (uy / len) * high * v, a[1] + uy * u - (ux / len) * high * v];
  return [at(-0.06, 1), at(1.06, 1), at(1.06, 0), at(-0.06, 0)];
}

/** Inclinação de uma linha de texto, medida pela base das letras. */
function lineSlope(parts) {
  if (parts.length < 5) return 0;
  const { a } = fitLine(parts.map((c) => [(c.x0 + c.x1) / 2, c.y1]));
  return Math.abs(a) < 0.2 ? a : 0;
}

/** Separa as linhas de texto da etiqueta: [{ x0, y0, x1, y1, parts }]. Ignora molduras e textos em pé. */
export function textSegments({ gray, width: w, height: h }) {
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i++) mask[i] = gray[i] < 130 ? 1 : 0;
  const comps = components(mask, w, h).list.map((c) => ({ ...c, w: c.x1 - c.x0 + 1, h: c.y1 - c.y0 + 1 }));
  const ink = comps.filter((c) => c.area > 12 && c.w < w * 0.4 && (c.h < h * 0.6 || (c.h < h * 0.92 && c.area > c.w * c.h * 0.25)));
  const glyphs = ink.filter((c) => c.h >= h * 0.018 && c.h >= 11 && c.w < c.h * 6 && c.h < c.w * 9).sort((a, b) => a.x0 - b.x0);
  const segs = [];
  for (const c of glyphs) {
    let best = null, bestGap = Infinity;
    for (const s of segs) {
      const last = s.parts[s.parts.length - 1];
      const hh = Math.max(last.h, c.h), gap = c.x0 - last.x1;
      const over = Math.min(last.y1, c.y1) - Math.max(last.y0, c.y0);
      if (gap > hh * 1.05 || over < Math.min(last.h, c.h) * 0.6 || Math.min(last.h, c.h) < hh * 0.6) continue;
      if (gap < bestGap) { best = s; bestGap = gap; }
    }
    if (best) best.parts.push(c); else segs.push({ parts: [c] });
  }
  // Une pedaços da mesma linha separados por espaço largo ou letra apagada
  const med = (s) => s.parts.map((c) => c.h).sort((a, b) => a - b)[Math.floor(s.parts.length / 2)];
  segs.sort((a, b) => a.parts[0].x0 - b.parts[0].x0);
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
    const a = segs[i].parts[segs[i].parts.length - 1], b = segs[j].parts[0];
    const sa = med(segs[i]), sb = med(segs[j]), gap = b.x0 - a.x1;
    const over = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
    if (gap < 0 || gap > Math.min(Math.max(sa, sb) * 2.2, w * 0.085) || Math.min(sa, sb) < Math.max(sa, sb) * 0.75 || over < Math.min(a.h, b.h) * 0.6) continue;
    segs[i].parts.push(...segs[j].parts); segs.splice(j, 1); j = i;
  }
  // Centavos pequenos no alto, logo depois do número grande ("2" + ",99")
  const last = (s) => s.parts[s.parts.length - 1];
  const centsOf = new Map();
  for (const big of segs) {
    if (med(big) < h * 0.12 || big.parts.length > 3) continue;
    const c = segs.find((s) => {
      const gap = s.parts[0].x0 - last(big).x1, ratio = med(s) / med(big);
      return s.parts.length === 2 && gap > -5 && gap < med(big) * 0.5 && ratio > 0.25 && ratio < 0.75
        && Math.abs(s.parts[0].y0 - last(big).y0) < med(big) * 0.25;
    });
    if (c) centsOf.set(big, c);
  }
  const small = new Set(centsOf.values());
  const finish = (s) => {
    const box = { x0: Math.min(...s.parts.map((c) => c.x0)), x1: Math.max(...s.parts.map((c) => c.x1)), y0: Math.min(...s.parts.map((c) => c.y0)), y1: Math.max(...s.parts.map((c) => c.y1)) };
    const size = med(s);
    // Junta vírgulas, pontos e acentos, que são pequenos demais para formar linha
    const parts = ink.filter((c) => {
      const cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2;
      return cx > box.x0 - size * 0.2 && cx < box.x1 + size * 0.2 && cy > box.y0 - size * 0.25 && cy < box.y1 + size * 0.25 && c.h < size * 1.5;
    });
    for (const c of parts) { box.x0 = Math.min(box.x0, c.x0); box.x1 = Math.max(box.x1, c.x1); box.y0 = Math.min(box.y0, c.y0); box.y1 = Math.max(box.y1, c.y1); }
    return { ...box, size, parts, slope: lineSlope(s.parts) };
  };
  return segs.filter((s) => !small.has(s) && (s.parts.length > 1 || centsOf.has(s))).map((s) => {
    const out = finish(s);
    return centsOf.has(s) ? { ...out, cents: finish(centsOf.get(s)) } : out;
  }).filter((s) => s.cents || s.x1 - s.x0 > s.size * 1.1).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
}
