// Interpreta o texto lido (OCR) de uma etiqueta de preço de supermercado,
// usando apenas regras. Nada de IA ou serviço externo.

export function normalize(s) {
  return String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase();
}

// Corrige trocas comuns do OCR dentro de números (O→0, l/I→1, S→5, B→8).
function fixDigits(s) {
  return s.replace(/(?<=[\d$])[O](?=[\d,.\s])|(?<=[\d,.])[O]/g, '0')
    .replace(/(?<=\d)[IL|](?=\d)/g, '1')
    .replace(/(?<=\d)S(?=\d)/g, '5')
    .replace(/(?<=\d)B(?=\d)/g, '8');
}

const PRICE_RE = /(?:R\s?\$\s*)?(\d{1,4})\s?[,.]\s?(\d{2})(?![\d])/g;
const PRICE_NOSEP_RE = /R\s?\$\s*(\d{3,5})(?![\d,.])/g;

function pricesIn(text) {
  const out = [];
  let m;
  PRICE_RE.lastIndex = 0;
  while ((m = PRICE_RE.exec(text))) {
    out.push({ value: Number(m[1]) + Number(m[2]) / 100, index: m.index, end: m.index + m[0].length });
  }
  PRICE_NOSEP_RE.lastIndex = 0;
  while ((m = PRICE_NOSEP_RE.exec(text))) {
    const d = m[1];
    out.push({ value: Number(d.slice(0, -2)) + Number(d.slice(-2)) / 100, index: m.index, end: m.index + m[0].length });
  }
  return out.filter((p) => p.value > 0 && p.value < 5000);
}

const REF_RE = /(\/\s?KG|POR\s?KG|\bKG\b|\/\s?L\b|POR\s?LITRO|\bLITRO\b|100\s?G|100\s?ML|\/\s?100|PRECO\s?POR|UNIDADE\s?DE\s?MEDIDA)/;
const STOP_WORDS = /(OFERTA|PROMO|PRECO|PREÇO|CODIGO|COD\.|VALIDADE|LEVE|PAGUE|CADA|UNID|A PARTIR|ACIMA|ATACADO|VAREJO|R\$|EAN|SKU|DATA|ATE\s\d|VALIDO)/;

/**
 * lines: Array<string | { text: string, height?: number }>
 * catalog (opcional): lista de produtos { id, name } para achar o nome.
 * Retorna { name, product, barcode, mode, unitPrice, promo, prices }.
 */
export function parseTag(lines, catalog = []) {
  const L = lines
    .map((l) => (typeof l === 'string' ? { text: l, height: 0 } : l))
    .map((l) => ({ ...l, norm: fixDigits(normalize(l.text)).replace(/\s+/g, ' ').trim() }))
    .filter((l) => l.norm);
  const all = L.map((l) => l.norm).join(' \n ');

  // Código de barras impresso (EAN-13 / EAN-8)
  const ean = (all.match(/\b(\d{13}|\d{8})\b/) || [])[1] || null;

  // Preços de cada linha, separando os de referência (por kg/L)
  const prices = [];
  L.forEach((l, li) => {
    for (const p of pricesIn(l.norm)) {
      const around = l.norm.slice(Math.max(0, p.index - 18), p.end + 10);
      prices.push({ ...p, line: li, height: l.height || 0, ref: REF_RE.test(around), lineText: l.norm });
    }
  });

  let promo = null;
  const used = new Set();

  // Leve N pague M
  let m = all.match(/LEVE\s*(\d{1,2})\s*(?:UN\w*\s*)?PAGUE\s*(\d{1,2})/);
  if (m) promo = { type: 'pague', n: Number(m[1]), pay: Number(m[2]) };

  // Leve N por R$ X  |  N por R$ X  |  N un. R$ X  | levando N ... R$ X  | a partir de N ... R$ X
  let promoN = null, promoPrice = null, promoKind = null;
  if (!promo) {
    const re = /(LEVE|LEVANDO|A PARTIR DE|APARTIR DE|ACIMA DE|NA COMPRA DE|COMPRANDO)?\s*(\d{1,2})\s*(?:UN\w*|UNIDADES|PCS|PECAS|ITENS)?\.?\s*(?:POR|=|E|SAI|SAEM|:|-)?\s*(?:A|POR)?\s*(?:R\s?\$\s*)?(\d{1,4})\s?[,.]\s?(\d{2})(?!\d)(\s*(CADA|\/\s?UN|A UNIDADE|UN\b))?/g;
    let r;
    while ((r = re.exec(all))) {
      const kw = r[1];
      const hasPor = /POR|=|SAI|SAEM/.test(r[0]);
      if (!kw && !hasPor) continue; // "2 99" solto não é promoção
      const n = Number(r[2]);
      if (n < 2 || n > 24) continue;
      promoN = n;
      promoPrice = Number(r[3]) + Number(r[4]) / 100;
      promoKind = r[5] ? 'cada' : (kw && /PARTIR|ACIMA/.test(kw) ? 'cada?' : 'total?');
      used.add(promoPrice);
      break;
    }
  }

  const isKg = /(\bKG\b|\/\s?KG|POR\s?KG|QUILO)/.test(all);

  // Preço unitário: o maior tamanho de fonte entre os preços que não são referência nem a promoção
  let candidates = prices.filter((p) => !p.ref && !used.has(round(p.value)) && !used.has(p.value));
  if (!candidates.length) candidates = prices.filter((p) => !used.has(p.value));
  candidates.sort((a, b) => (b.height - a.height) || (a.line - b.line));
  let unitPrice = candidates.length ? candidates[0].value : null;

  // Se a etiqueta tem só preço por kg (hortifrúti, açougue), o item é vendido por peso
  let mode = 'un';
  const nonRef = prices.filter((p) => !p.ref && !used.has(p.value));
  if (isKg && !nonRef.length && prices.length) {
    mode = 'kg';
    unitPrice = prices.filter((p) => !used.has(p.value)).sort((a, b) => b.height - a.height)[0]?.value ?? unitPrice;
  }

  if (promoN && promoPrice != null) {
    if (unitPrice == null) {
      unitPrice = promoKind === 'cada' ? null : round(promoPrice / promoN);
    }
    let kind = promoKind;
    if (kind.endsWith('?')) {
      // Sem a palavra "cada": se o valor é menor que o unitário, é preço por unidade; senão, total do pacote
      kind = unitPrice != null && promoPrice < unitPrice ? 'cada' : 'total';
      if (kind === 'total' && unitPrice != null && promoPrice <= unitPrice) kind = 'cada';
    }
    promo = kind === 'cada'
      ? { type: 'apartir', n: promoN, price: promoPrice }
      : { type: 'leve', n: promoN, price: promoPrice };
    if (unitPrice == null) unitPrice = promoPrice;
  }
  if (promo && promo.type === 'pague' && unitPrice == null && prices.length) unitPrice = prices[0].value;

  // Nome: linhas com bastante letra e sem preço/palavras de etiqueta
  const nameLines = L.filter((l) => {
    const letters = (l.norm.match(/[A-Z]/g) || []).length;
    if (letters < 3) return false;
    if (pricesIn(l.norm).length) return false;
    if (STOP_WORDS.test(l.norm)) return false;
    return letters / l.norm.replace(/\s/g, '').length > 0.6;
  });
  const rawName = nameLines.slice(0, 2).map((l) => l.norm).join(' ').replace(/[^A-Z0-9 ,.\-]/g, '').replace(/\s+/g, ' ').trim();
  const product = rawName ? bestMatch(rawName, catalog) : null;

  return {
    name: rawName ? titleCase(rawName) : '',
    product,
    barcode: ean,
    mode,
    unitPrice: unitPrice != null ? round(unitPrice) : null,
    promo,
    prices: [...new Set(prices.map((p) => round(p.value)))],
  };
}

function round(n) { return Math.round(n * 100) / 100; }

export function titleCase(s) {
  return s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}

function tokens(s) {
  return normalize(s).replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter((t) => t.length > 1);
}

/** Acha o produto do catálogo mais parecido com o texto (sobreposição de palavras). */
export function bestMatch(text, catalog) {
  const tt = tokens(text);
  if (!tt.length || !catalog?.length) return null;
  let best = null, bestScore = 0;
  for (const p of catalog) {
    const pt = tokens(p.name);
    if (!pt.length) continue;
    let hit = 0;
    for (const w of pt) {
      if (tt.includes(w)) { hit += 1; continue; }
      // Palavra cortada ou com erro do OCR: vale meio ponto
      if (tt.some((t) => (t.length >= 3 && w.length >= 3 && (w.includes(t) || t.includes(w))) || (t.length >= 5 && w.length >= 5 && t.slice(0, 5) === w.slice(0, 5)))) hit += 0.5;
    }
    const score = hit / pt.length;
    if (score > bestScore) { best = p; bestScore = score; }
  }
  return bestScore >= 0.5 ? best : null;
}
