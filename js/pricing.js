// Cálculo de preço de um item, considerando promoções e venda por kg.

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export function fmt(n) {
  return (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/**
 * item: {
 *   mode: 'un' | 'kg',
 *   qty: número de unidades (mode 'un'),
 *   weight: peso em kg (mode 'kg'),
 *   unitPrice: preço da unidade ou do kg,
 *   promo: null | { type: 'leve', n, price }      // leve N por R$ price (total)
 *                | { type: 'pague', n, pay }       // leve N pague M
 *                | { type: 'apartir', n, price }   // a partir de N un, R$ price cada
 * }
 */
export function itemTotal(item) {
  const unit = Number(item.unitPrice) || 0;
  if (item.mode === 'kg') return round2(unit * (Number(item.weight) || 0));
  const qty = Math.max(0, Math.floor(Number(item.qty) || 0));
  const p = item.promo;
  if (!p || !p.n) return round2(unit * qty);
  if (p.type === 'leve') {
    const packs = Math.floor(qty / p.n);
    return round2(packs * p.price + (qty % p.n) * unit);
  }
  if (p.type === 'pague') {
    const packs = Math.floor(qty / p.n);
    return round2((packs * p.pay + (qty % p.n)) * unit);
  }
  if (p.type === 'apartir') {
    return round2(qty * (qty >= p.n ? p.price : unit));
  }
  return round2(unit * qty);
}

export function promoLabel(p) {
  if (!p) return '';
  if (p.type === 'leve') return `Leve ${p.n} por ${fmt(p.price)}`;
  if (p.type === 'pague') return `Leve ${p.n} pague ${p.pay}`;
  if (p.type === 'apartir') return `A partir de ${p.n} un: ${fmt(p.price)} cada`;
  return '';
}

/** Quantas unidades faltam para ativar a promoção (para dar a dica "leve mais 1"). */
export function promoHint(item) {
  const p = item.promo;
  if (!p || item.mode === 'kg') return '';
  const qty = Number(item.qty) || 0;
  const rest = qty % p.n;
  if (p.type === 'apartir') {
    if (qty >= p.n) return '';
    const faltam = p.n - qty;
    const economia = round2(itemTotal({ ...item, qty: p.n }) );
    return `Levando ${p.n} sai ${fmt(economia)} (faltam ${faltam})`;
  }
  if (rest === 0) return '';
  const faltam = p.n - rest;
  return `Leve mais ${faltam} para ativar a promoção`;
}
