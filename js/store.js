// Dados guardados só no celular (localStorage). Nada sai do aparelho.
import { seedProducts } from './seed.js';
import { itemTotal, round2 } from './pricing.js';

const KEY = 'compraclara.v1';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

let db = load();
localStorage.setItem(KEY, JSON.stringify(db));

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return migrate(JSON.parse(raw));
  } catch (e) { console.warn('dados inválidos', e); }
  return { version: 1, products: seedProducts(), trips: [], currentTripId: null, settings: { defaultBudget: 0, lastStore: '' } };
}
function migrate(d) {
  d.products ||= []; d.trips ||= []; d.settings ||= { defaultBudget: 0, lastStore: '' };
  return d;
}
export function save() { localStorage.setItem(KEY, JSON.stringify(db)); }
export const data = () => db;

// ---------- Produtos ----------
export const products = () => db.products;
export const productById = (id) => db.products.find((p) => p.id === id);
export const productByBarcode = (code) => db.products.find((p) => p.barcodes?.includes(code));

export function addProduct({ name, category = 'Outros', mode = 'un', barcode }) {
  const p = { id: uid(), name: name.trim(), category, mode, barcodes: barcode ? [barcode] : [] };
  db.products.push(p); save();
  return p;
}
export function updateProduct(id, patch) {
  const p = productById(id); if (!p) return;
  Object.assign(p, patch); save();
}
export function linkBarcode(productId, code) {
  if (!code) return;
  for (const p of db.products) p.barcodes = (p.barcodes || []).filter((c) => c !== code);
  const p = productById(productId); if (p) { p.barcodes.push(code); save(); }
}

// ---------- Idas ao mercado ----------
export const trips = () => db.trips;
export const currentTrip = () => db.trips.find((t) => t.id === db.currentTripId && !t.closedAt) || null;

export function startTrip({ store, budget }) {
  const t = { id: uid(), store: store.trim() || 'Mercado', budget: Number(budget) || 0, startedAt: new Date().toISOString(), closedAt: null, paid: null, items: [] };
  db.trips.unshift(t); db.currentTripId = t.id;
  db.settings.lastStore = t.store; if (t.budget) db.settings.defaultBudget = t.budget;
  save(); return t;
}
export function closeTrip(tripId, paid) {
  const t = db.trips.find((x) => x.id === tripId); if (!t) return;
  t.closedAt = new Date().toISOString();
  t.paid = paid === '' || paid == null ? null : round2(paid);
  if (db.currentTripId === tripId) db.currentTripId = null;
  save();
}
export function deleteTrip(tripId) {
  db.trips = db.trips.filter((t) => t.id !== tripId);
  if (db.currentTripId === tripId) db.currentTripId = null;
  save();
}
export function reopenTrip(tripId) {
  const t = db.trips.find((x) => x.id === tripId); if (!t) return;
  t.closedAt = null; db.currentTripId = t.id; save();
}

export function addItem(tripId, item) {
  const t = db.trips.find((x) => x.id === tripId); if (!t) return;
  // Mesmo produto e mesmo preço: soma a quantidade
  const same = t.items.find((i) => i.productId === item.productId && i.mode === 'un' && item.mode === 'un'
    && i.unitPrice === item.unitPrice && JSON.stringify(i.promo) === JSON.stringify(item.promo));
  if (same) same.qty += item.qty || 1;
  else t.items.unshift({ id: uid(), addedAt: new Date().toISOString(), ...item });
  save();
}
export function updateItem(tripId, itemId, patch) {
  const t = db.trips.find((x) => x.id === tripId); const i = t?.items.find((x) => x.id === itemId);
  if (i) { Object.assign(i, patch); save(); }
}
export function removeItem(tripId, itemId) {
  const t = db.trips.find((x) => x.id === tripId); if (!t) return;
  t.items = t.items.filter((i) => i.id !== itemId); save();
}

export const tripTotal = (t) => round2(t.items.reduce((s, i) => s + itemTotal(i), 0));
/** Valor que conta para o mês: o cobrado no caixa, se informado; senão o previsto. */
export const tripSpent = (t) => (t.paid != null ? t.paid : tripTotal(t));
export const tripDate = (t) => new Date(t.startedAt);

// ---------- Meses e preços ----------
export const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

export function monthTotals(n = 6) {
  const now = new Date();
  const out = [];
  for (let k = n - 1; k >= 0; k--) {
    const d = new Date(now.getFullYear(), now.getMonth() - k, 1);
    const key = monthKey(d);
    const ts = db.trips.filter((t) => monthKey(tripDate(t)) === key);
    out.push({ key, date: d, total: round2(ts.reduce((s, t) => s + tripSpent(t), 0)), trips: ts.length });
  }
  return out;
}

/** Preço por unidade (ou por kg) efetivamente registrado de cada produto, em ordem de data. */
export function priceHistory(productId) {
  const rows = [];
  for (const t of db.trips) {
    for (const i of t.items) {
      if (i.productId !== productId) continue;
      rows.push({ date: new Date(i.addedAt || t.startedAt), store: t.store, unitPrice: i.unitPrice, mode: i.mode, promo: i.promo });
    }
  }
  return rows.sort((a, b) => a.date - b.date);
}
export function lastPrice(productId) {
  const h = priceHistory(productId); return h.length ? h[h.length - 1] : null;
}

// ---------- Backup ----------
export function exportJSON() { return JSON.stringify(db, null, 1); }
export function importJSON(text) {
  const d = migrate(JSON.parse(text));
  if (!Array.isArray(d.products) || !Array.isArray(d.trips)) throw new Error('Arquivo inválido');
  db = d; save();
}
