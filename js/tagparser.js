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
const STOP_WORDS = /(OFERTA|PROMO|PRECO|PREÇO|CODIGO|COD\.|VALIDADE|LEVE|PAGUE|CADA|UNID|A PARTIR|ACIMA|ATACADO|VAREJO|R\$|EAN|SKU|DATA|ATE\s\d|VALIDO|PERIODO|ESTOQUE|\bLOJA\b|^COD\b|^FL\b|LIMITE|CLIENTE|FATURA|CARTAO|CARTOES|\bAPP\b|\bUND\b|PARTIR|UNIDADE|TRIB|MEDIA K)/;

// Total de várias unidades: KIT C/ 3UN, CX C/ 72, FD C/ 12, EV C/ 2 UN
// Preço que só vale com app, clube ou cartão da loja
const MEMBER_RE = /\b(APP|CLUBE|CLIENTE|CARTAO|CARTOES|FATURA)\b/;
// Linhas informativas: preço médio por quilo e imposto
const INFO_RE = /\b(MEDIA?\.?A?\s*K|TRIB)/;
const PACK_RE = /\b(?:KIT|CXA?|CAIXA|FD|FARDO|EV|EMB|PCT|PACK)\.?\s*C[\/I|]?\s*(\d{1,3})?/;

function removeWhere(list, fn) { for (let i = list.length - 1; i >= 0; i--) if (fn(list[i])) list.splice(i, 1); }

const eanOk = (c) => {
  const d = c.padStart(13, '0').split('').map(Number);
  return (10 - (d.slice(0, 12).reduce((s, n, i) => s + n * (i % 2 ? 3 : 1), 0) % 10)) % 10 === d[12];
};

/** Código de barras impresso em números. Só aceita se o dígito verificador fechar. */
function findEAN(texts) {
  for (const t of texts) {
    const runs = [...(t.match(/\d{8,13}/g) || []), t.replace(/^\D*EAN\D*/, '').replace(/\s/g, '')];
    for (const c of runs) {
      if (!/^(\d{13}|\d{8})$/.test(c)) continue;
      // Só códigos do Brasil (789/790): um número mal lido pode fechar a conta por acaso
      if (/^(789|790)/.test(c) && eanOk(c)) return c;
      // Produto brasileiro começa com 789: corrige um 8 que saiu parecido com 3, 5 ou 6
      const br = c.replace(/^7[0356]9/, '789');
      if (c.length === 13 && br !== c && eanOk(br)) return br;
    }
  }
  return null;
}

/** Condição de um preço de app/cartão: o texto logo acima dele, até o preço anterior; senão, o de baixo. */
function memberLabel(p, L, others) {
  const overlaps = (l) => l.x0 != null && Math.min(l.x1, p.x1) - Math.max(l.x0, p.x0) > Math.min(l.x1 - l.x0, p.x1 - p.x0) * 0.5;
  const ceil = Math.max(-Infinity, ...others.filter((o) => o.y1 <= p.y0 && overlaps(o)).map((o) => o.y1));
  const above = L.filter((l) => overlaps(l) && l.y1 <= p.y0 + p.height * 0.2 && l.y0 >= ceil).map((l) => l.norm).join(' ');
  const below = L.filter((l) => overlaps(l) && l.y0 >= p.y1 - p.height * 0.2 && l.y0 - p.y1 < p.height).map((l) => l.norm).join(' ');
  const text = MEMBER_RE.test(above) ? above : below;
  const card = /CARTAO|CARTOES|FATURA/.test(text), app = /\bAPP\b/.test(text);
  if (card && app) return text === above ? 'App + cartão' : 'App ou cartão';
  return card ? 'Cartão da loja' : app ? 'No app' : /CLUBE/.test(text) ? 'Clube' : 'Cliente cadastrado';
}

/** Etiqueta com dois preços: VAREJO e ATACADO / A PARTIR DE N UN. Retorna { retail, promo } ou null. */
function findWholesale(L, prices, all, packLines) {
  if (/ATACADO\s*E\s*VAREJO/.test(all)) return null;
  const from = all.match(/(?:PARTIR\s*DE|ACIMA\s*DE)\s*:?\s*(\d{1,3})/)
    || (/PARTIR/.test(all) && all.match(/\bDE\s*(\d{1,3})\s*UN/)) || null;
  const atac = L.find((l) => /ATACADO\b/.test(l.norm)) || L.find((l) => /PARTIR/.test(l.norm)), varejo = L.find((l) => /VAREJO/.test(l.norm));
  const main = prices.filter((p) => !p.ref).sort((a, b) => b.height - a.height).slice(0, 2);
  const placed = L.some((l) => l.x0 != null);
  // Sem a palavra VAREJO, só vale com "a partir de N" e a posição das linhas
  if (!atac || (!varejo && !(placed && from))) return null;
  // Só um dos dois preços foi lido: melhor não arriscar o preço errado
  if (main.length < 2) return { retail: null, promo: null };
  let [w, r] = main;
  if (varejo && atac !== varejo && atac.x0 != null && w.x != null) {
    const mid = (l) => (l.x0 + l.x1) / 2;
    if ((w.x - r.x) * (mid(atac) - mid(varejo)) < 0) [w, r] = [r, w];
  } else if (w.value > r.value) [w, r] = [r, w];
  const n = Number(from?.[1] || packLines.find((k) => /KIT/.test(k[0]) && k[1])?.[1] || 0);
  return { retail: r.value, promo: n >= 2 && w.value < r.value ? { type: 'apartir', n, price: round(w.value) } : null };
}

/**
 * lines: Array<string | { text, height?, x0?, x1?, y0?, y1? }>
 * catalog (opcional): lista de produtos { id, name } para achar o nome.
 * Retorna { name, product, barcode, mode, unitPrice, promo, options, prices }.
 */
export function parseTag(lines, catalog = []) {
  const L = lines
    .map((l) => (typeof l === 'string' ? { text: l, height: 0 } : l))
    .map((l) => ({ ...l, norm: fixDigits(normalize(l.text)).replace(/\s+/g, ' ').trim() }))
    .filter((l) => l.norm);
  const all = L.map((l) => l.norm).join(' \n ');

  const ean = findEAN(L.map((l) => l.norm));

  // Preços de cada linha, separando os de referência (por kg/L)
  const prices = [];
  L.forEach((l, li) => {
    for (const p of pricesIn(l.norm)) {
      const around = l.norm.slice(Math.max(0, p.index - 18), p.end + 10);
      prices.push({ ...p, line: li, height: l.height || 0, ref: REF_RE.test(around), pack: PACK_RE.test(l.norm.slice(0, p.index)), x: l.x0 != null ? (l.x0 + l.x1) / 2 : null, x0: l.x0, x1: l.x1, y0: l.y0, y1: l.y1, lineText: l.norm });
    }
  });

  // Total de kit, caixa ou embalagem ("KIT C/ 3UN R$ 8,97") não é o preço do produto,
  // nem os valores em letra bem menor que a do preço principal.
  const packLines = L.map((l) => l.norm).map((t) => t.match(PACK_RE)).filter(Boolean);
  removeWhere(prices, (p) => p.pack || INFO_RE.test(p.lineText));
  const member = L.filter((l) => l.x0 != null && MEMBER_RE.test(l.norm));
  const conditional = (p) => member.some((l) => {
    const over = Math.min(l.x1, p.x1) - Math.max(l.x0, p.x0), gap = Math.max(l.y0 - p.y1, p.y0 - l.y1);
    return over > Math.min(l.x1 - l.x0, p.x1 - p.x0) * 0.5 && gap < p.height;
  });
  // Guarda os preços de app/cartão à parte: aparecem como opção, mas não são o preço normal
  const memberPrices = prices.some((p) => !conditional(p)) ? prices.filter(conditional) : [];
  removeWhere(prices, (p) => memberPrices.includes(p));
  const tallest = Math.max(0, ...prices.filter((p) => !p.ref).map((p) => p.height));
  if (tallest) removeWhere(prices, (p) => !p.ref && p.height < tallest * 0.5 && !/LEVE|LEVANDO|PARTIR|ACIMA|POR|CADA/.test(p.lineText));

  let promo = null;
  const used = new Set();

  // Etiqueta de atacarejo: um preço no ATACADO (a partir de N un) e outro no VAREJO
  const wholesale = findWholesale(L, prices, all, packLines);

  // Leve N pague M
  let m = all.match(/LEVE\s*(\d{1,2})\s*(?:UN\w*\s*)?PAGUE\s*(\d{1,2})/);
  if (m) promo = { type: 'pague', n: Number(m[1]), pay: Number(m[2]) };

  // Leve N por R$ X  |  N por R$ X  |  N un. R$ X  | levando N ... R$ X  | a partir de N ... R$ X
  let promoN = null, promoPrice = null, promoKind = null;
  if (!promo && !wholesale) {
    const re = /(LEVE|LEVANDO|A PARTIR DE|APARTIR DE|ACIMA DE|NA COMPRA DE|COMPRANDO)?:?\s*(\d{1,2})\s*(?:UN\w*|UNIDADES|PCS|PECAS|ITENS)?\.?\s*(?:POR|=|E|SAI|SAEM|:|-)?\s*(?:A|POR)?\s*(?:R\s?\$\s*)?(\d{1,4})\s?[,.]\s?(\d{2})(?!\d)(\s*(CADA|\/\s?UN|A UNIDADE|UN\b))?/g;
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
  if (wholesale) { unitPrice = wholesale.retail; promo = wholesale.promo; mode = 'un'; }
  if (promo && promo.type === 'pague' && unitPrice == null && prices.length) unitPrice = prices[0].value;

  // Todos os preços de venda da etiqueta, com a condição de cada um; o primeiro é o normal
  const options = [];
  if (unitPrice != null) {
    options.push({ label: mode === 'kg' ? 'Por kg' : wholesale && /VAREJO/.test(all) ? 'Varejo' : 'Normal', price: round(unitPrice) });
    if (promo?.type === 'apartir') options.push({ label: `A partir de ${promo.n} un`, price: promo.price, qty: promo.n });
    if (promo?.type === 'leve') options.push({ label: `Leve ${promo.n} (total)`, price: promo.price, qty: promo.n });
    for (const p of memberPrices.filter((x) => x.height >= tallest * 0.5).sort((a, b) => a.y0 - b.y0)) {
      options.push({ label: memberLabel(p, L, memberPrices), price: round(p.value), member: true });
    }
    // Preço grande sem condição legível também aparece
    for (const p of prices) if (!p.ref && p.x0 != null) options.push({ label: 'Outro preço', price: round(p.value), member: true });
    for (let i = options.length - 1; i > 0; i--) if (options.findIndex((o) => o.price === options[i].price) < i) options.splice(i, 1);
  }

  // Nome: linhas com bastante letra e sem preço/palavras de etiqueta
  const nameLines = L.filter((l) => {
    const letters = (l.norm.match(/[A-Z]/g) || []).length;
    if (letters < 3 || (l.conf != null && l.conf < 50)) return false; // cortado pelo trilho: melhor sem nome
    if (pricesIn(l.norm).length) return false;
    if (STOP_WORDS.test(l.norm)) return false;
    return letters / l.norm.replace(/\s/g, '').length > 0.6;
  });
  if (nameLines.some((l) => l.x0 != null)) {
    // Com a posição das linhas: o nome é o texto maior acima do preço
    const priceTop = Math.min(Infinity, ...L.filter((l) => l.height === tallest && pricesIn(l.norm).length).map((l) => l.y0));
    const priceLines = L.filter((l) => l.height >= tallest * 0.5 && pricesIn(l.norm).length);
    removeWhere(nameLines, (l) => l.y0 > priceTop && (!priceLines.some((p) => l.y0 < p.y1) || l.height < tallest * 0.35 || priceLines.some((p) => l.x0 < p.x1 && l.x1 > p.x0)));
    const big = Math.max(0, ...nameLines.map((l) => l.height));
    removeWhere(nameLines, (l) => l.height < big * 0.6);
  }
  const rawName = nameLines.slice(0, 2).map((l) => l.norm).join(' ').replace(/[^A-Z0-9 ,.\-]/g, '').replace(/\s+/g, ' ').trim();
  const product = rawName ? bestMatch(rawName, catalog) : null;

  return {
    name: rawName ? titleCase(rawName) : '',
    product,
    barcode: ean,
    mode,
    unitPrice: unitPrice != null ? round(unitPrice) : null,
    promo,
    options,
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
    let hit = 0, first = false;
    for (const w of pt) {
      if (tt.includes(w)) { hit += 1; first ||= w === pt[0]; continue; }
      // Palavra cortada ou com erro do OCR: vale meio ponto
      if (tt.some((t) => (t.length >= 3 && w.length >= 3 && (w.startsWith(t) || (w.endsWith(t) && w.length - t.length < 3) || (t.length > 3 && w.includes(t)) || (w.length > 3 && t.startsWith(w)))) || (t.length >= 5 && w.length >= 5 && t.slice(0, 5) === w.slice(0, 5)))) { hit += 0.5; first ||= w === pt[0]; }
    }
    if (!first) continue; // "INTEIRO" sozinho não faz de um cogumelo um "Frango inteiro"
    const score = hit / pt.length;
    if (score > bestScore) { best = p; bestScore = score; }
  }
  return bestScore >= 0.5 ? best : null;
}
