// Câmera: leitura de código de barras e foto da etiqueta.
// Tudo roda no próprio celular (sem IA e sem enviar imagens para fora).

import { findLabel, straighten, findWhiteLabel, followText, darkPanels, textSegments, areaAbove } from './label.js';

let stream = null;
let detector = null;
let ocrWorker = null;
let ocrLoading = null;

export async function openCamera(video) {
  stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    audio: false,
  });
  video.srcObject = stream;
  video.setAttribute('playsinline', '');
  await video.play();
  // Foco contínuo, quando o aparelho permite
  try {
    const track = stream.getVideoTracks()[0];
    const caps = track.getCapabilities?.();
    if (caps?.focusMode?.includes('continuous')) await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
  } catch { /* sem suporte */ }
}

export function closeCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}

export async function setTorch(on) {
  try {
    const track = stream?.getVideoTracks()[0];
    if (track?.getCapabilities?.().torch) { await track.applyConstraints({ advanced: [{ torch: on }] }); return true; }
  } catch { /* */ }
  return false;
}

// ---------- Código de barras ----------
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'];

function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej;
    document.head.appendChild(s);
  });
}

async function getDetector() {
  if (detector) return detector;
  if ('BarcodeDetector' in window) {
    try {
      const sup = await window.BarcodeDetector.getSupportedFormats();
      if (sup.includes('ean_13')) { detector = new window.BarcodeDetector({ formats: FORMATS.filter((f) => sup.includes(f)) }); return detector; }
    } catch { /* usa o leitor embutido */ }
  }
  await loadScript('./vendor/zxing/barcode-ponyfill.js');
  const api = window.BarcodeDetectionAPI;
  api.prepareZXingModule({
    overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? new URL('./vendor/zxing/' + path, location.href).href : prefix + path) },
  });
  detector = new api.BarcodeDetector({ formats: FORMATS });
  return detector;
}

/** Procura código de barras no vídeo até achar um válido. Retorna uma função para parar. */
export function scanBarcodes(video, onCode) {
  let stop = false;
  let lastCode = null, hits = 0;
  (async () => {
    const det = await getDetector();
    while (!stop) {
      if (video.readyState >= 2) {
        try {
          const found = await det.detect(video);
          const code = found.find((b) => validEAN(b.rawValue) || b.format === 'code_128')?.rawValue;
          if (code) {
            // Confirma o mesmo código duas vezes seguidas para evitar leitura errada
            hits = code === lastCode ? hits + 1 : 1; lastCode = code;
            if (hits >= 2) { stop = true; onCode(code); break; }
          }
        } catch { /* quadro ruim */ }
      }
      await new Promise((r) => setTimeout(r, 120));
    }
  })();
  return () => { stop = true; };
}

export function validEAN(code) {
  if (!/^\d{8}$|^\d{12,13}$/.test(code || '')) return false;
  const d = code.padStart(13, '0').split('').map(Number);
  const sum = d.slice(0, 12).reduce((s, n, i) => s + n * (i % 2 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === d[12];
}

// ---------- Etiqueta (OCR local) ----------
export function warmUpOCR() {
  if (ocrWorker || ocrLoading) return ocrLoading;
  ocrLoading = (async () => {
    if (!window.Tesseract) await loadScript('./vendor/tesseract/tesseract.min.js');
    const base = new URL('./vendor/tesseract/', location.href).href;
    ocrWorker = await window.Tesseract.createWorker('por', 1, {
      workerPath: base + 'worker.min.js',
      corePath: base + 'core',
      langPath: base + 'lang',
      gzip: true,
    });
    await ocrWorker.setParameters({ tessedit_pageseg_mode: '11', preserve_interword_spaces: '1' });
    return ocrWorker;
  })();
  return ocrLoading;
}

/** Recorta a área da moldura e devolve um canvas (com o contraste aumentado, se enhanced). */
export function captureFrame(video, frameEl, enhanced = true) {
  const vw = video.videoWidth, vh = video.videoHeight;
  const vr = video.getBoundingClientRect();
  // object-fit: cover — calcula a escala usada para exibir o vídeo
  const scale = Math.max(vr.width / vw, vr.height / vh);
  const offX = (vw * scale - vr.width) / 2, offY = (vh * scale - vr.height) / 2;
  let sx = 0, sy = 0, sw = vw, sh = vh;
  if (frameEl) {
    const fr = frameEl.getBoundingClientRect();
    sx = (fr.left - vr.left + offX) / scale; sy = (fr.top - vr.top + offY) / scale;
    sw = fr.width / scale; sh = fr.height / scale;
    // Margem extra em volta da moldura
    const mx = sw * 0.08, my = sh * 0.12;
    sx = Math.max(0, sx - mx); sy = Math.max(0, sy - my);
    sw = Math.min(vw - sx, sw + 2 * mx); sh = Math.min(vh - sy, sh + 2 * my);
  }
  const target = Math.min(1600, Math.max(1000, sw));
  const k = target / sw;
  const c = document.createElement('canvas');
  c.width = Math.round(sw * k); c.height = Math.round(sh * k);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, c.width, c.height);
  if (enhanced) enhance(ctx, c.width, c.height);
  return c;
}

function enhance(ctx, w, h) {
  const img = ctx.getImageData(0, 0, w, h); const d = img.data;
  let min = 255, max = 0;
  const g = new Uint8ClampedArray(w * h);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    g[j] = v; if (v < min) min = v; if (v > max) max = v;
  }
  const range = Math.max(1, max - min);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const v = ((g[j] - min) / range) * 255;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
}

/** Lê o texto do canvas e devolve linhas com a altura (tamanho da letra). */
export async function readTag(canvas) {
  const w = await warmUpOCR();
  await w.setParameters({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: '' });
  const { data } = await w.recognize(canvas, {}, { blocks: true, text: true });
  const lines = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) {
    if (l.text.trim()) lines.push({ text: l.text.trim(), height: l.bbox.y1 - l.bbox.y0 });
  }
  if (!lines.length && data.text) data.text.split('\n').forEach((t) => t.trim() && lines.push({ text: t.trim(), height: 0 }));
  return lines;
}

/**
 * Leitura principal: acha a etiqueta na imagem (amarela ou branca), endireita e lê linha por linha.
 * accept(linhas) diz se a leitura serve. Devolve linhas com texto e posição, ou null se não achou.
 */
export async function readLabel(video, accept = () => true) {
  const shot = captureFrame(video, null, false);
  const img = shot.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, shot.width, shot.height);
  // Tenta primeiro a mais central e maior
  const yellow = findLabel(img), white = findWhiteLabel(img);
  const tries = [yellow && [yellow, readYellow], white && [white, readWhite]].filter(Boolean).sort((a, b) => b[0].score - a[0].score);
  for (const [quad, reader] of tries) {
    const lines = await reader(img, quad);
    if (accept(lines)) return lines;
  }
  return null;
}

async function readYellow(img, quad) {
  const tag = straighten(img, quad);
  const lines = await readSegments(tag);
  // Faixa comprida só com o preço (cartaz de oferta): o nome fica logo acima
  // (só se a faixa tiver mesmo números; senão é uma embalagem amarela)
  if (tag.width > tag.height * 2.6 && lines.some((l) => /\d,\d{2}/.test(l.text))) {
    const above = straighten(img, areaAbove(quad));
    const up = await readSegments(above);
    lines.unshift(...up.map((l) => ({ ...l, y0: l.y0 - above.height, y1: l.y1 - above.height })));
  }
  return lines;
}

async function readWhite(img, box) {
  let tag = straighten(img, box);
  const quad = followText(box, textSegments(tag));
  if (quad !== box) tag = straighten(img, quad);
  const lines = await readSegments(tag);
  // Preço em letra branca sobre quadro preto
  for (const p of darkPanels(tag)) {
    const inside = await readSegments(p, tag.height);
    lines.push(...inside.map((l) => ({ ...l, x0: l.x0 + p.x, x1: l.x1 + p.x, y0: l.y0 + p.y, y1: l.y1 + p.y })));
  }
  return lines.sort((a, b) => a.y0 - b.y0);
}

async function readSegments(tag, fullHeight = tag.height) {
  const w = await warmUpOCR();
  const lines = [];
  let conf = 0;
  const read = async (s, whitelist, lean = 0, size = 40) => {
    await w.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: whitelist });
    const { data } = await w.recognize(segmentCanvas(tag, s, lean, size));
    conf = data.confidence;
    return data.text.trim();
  };
  for (const s of textSegments(tag, fullHeight)) {
    let text;
    if (s.cents) {
      const whole = (await read(s, '0123456789')).replace(/\D/g, ''), cents = (await read(s.cents, '0123456789')).replace(/\D/g, '');
      text = whole && cents.length === 2 ? `${whole},${cents}` : '';
    } else {
      text = await read(s, '');
      // Linha quase só de números (preço, código de barras): lê de novo aceitando só números
      const solid = text.replace(/\s/g, '');
      if (!/[$/:]/.test(solid) && solid.replace(/\D/g, '').length > solid.length * 0.6) text = (await read(s, '0123456789,')) || text;
      // Letra de preço que saiu duvidosa, ou com dígitos a mais ou a menos que os desenhados:
      // lê de novo e só aceita um preço inteiro, com a quantidade certa de dígitos
      const drawn = s.parts.filter((c) => c.h > s.size * 0.6).length;
      const fits = (t) => /^\d{1,4},\d{2}$/.test(t) && t.length - 1 === drawn;
      if (s.size > fullHeight * 0.12 && !fits(text) && (conf < 70 || /^\d+,\d{2}$/.test(text))) {
        // (tenta também desinclinar letra itálica e outro tamanho)
        const first = conf; let price = '';
        for (const [lean, size] of [[0, 40], [0.2, 40], [0.2, 30], [0, 56]]) {
          const t = await read(s, '0123456789,', lean, size);
          if (conf >= 60 && fits(t)) { price = t; break; }
        }
        if (price) text = price; else conf = first;
      }
    }
    if (text) lines.push({ text, conf: Math.round(conf), height: s.size, x0: s.x0, x1: s.x1, y0: s.y0, y1: s.y1 });
  }
  return lines;
}

/** Desenha uma linha da etiqueta sozinha, em fundo branco e no tamanho que o OCR lê melhor. */
function segmentCanvas({ gray, width }, s, lean, size) {
  const lift = Math.ceil(Math.abs(s.slope) * (s.x1 - s.x0)); // folga para endireitar a linha
  const pad = 3, w = s.x1 - s.x0 + 1 + 2 * pad, h = s.y1 - s.y0 + 1 + 2 * (pad + lift);
  const src = document.createElement('canvas'); src.width = w; src.height = h;
  const sctx = src.getContext('2d'); const out = sctx.createImageData(w, h);
  out.data.fill(255);
  const height = gray.length / width;
  for (const c of s.parts) {
    const dy = Math.round(s.slope * ((c.x0 + c.x1) / 2 - (s.x0 + s.x1) / 2));
    for (let y = Math.max(0, c.y0 - 2); y <= Math.min(height - 1, c.y1 + 2); y++) for (let x = Math.max(0, c.x0 - 2); x <= Math.min(width - 1, c.x1 + 2); x++) {
      const ox = x - s.x0 + pad, oy = y - dy - s.y0 + pad + lift;
      if (ox < 0 || oy < 0 || ox >= w || oy >= h) continue;
      const i = (oy * w + ox) * 4; out.data[i] = out.data[i + 1] = out.data[i + 2] = gray[y * width + x];
    }
  }
  sctx.putImageData(out, 0, 0);
  const k = size / s.size, side = Math.round(lean * h * k);
  const c = document.createElement('canvas'); c.width = Math.round(w * k) + 40 + side; c.height = Math.round(h * k) + 40;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = 'high';
  if (lean) ctx.transform(1, 0, lean, 1, -20 * lean, 0); // empurra a base para a direita: endireita o itálico
  ctx.drawImage(src, 20, 20, w * k, h * k);
  return c;
}
