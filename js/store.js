// Dados guardados só no celular (localStorage). Nada sai do aparelho.
import { seedProducts, mergeSeed } from './seed.js';
const SEED_VERSION = 2;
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
  return { version: 1, seedVersion: SEED_VERSION, products: seedProducts(), trips: [], currentTripId: null, settings: { defaultBudget: 0, lastStore: '' } };
}
function migrate(d) {
  d.products ||= []; d.trips ||= []; d.settings ||= { defaultBudget: 0, lastStore: '' };
  if ((d.seedVersion || 1) < SEED_VERSION) { mergeSeed(d.products); d.seedVersion = SEED_VERSION; }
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

export function startTrip({ store, budget, loc }) {
  const t = { id: uid(), store: store.trim() || 'Mercado', budget: Number(budget) || 0, startedAt: new Date().toISOString(), closedAt: null, paid: null, items: [] };
  if (loc) { t.loc = { lat: loc.lat, lon: loc.lon }; rememberPlace(t.store, loc); }
  db.trips.unshift(t); db.currentTripId = t.id;
  db.settings.lastStore = t.store; if (t.budget) db.settings.defaultBudget = t.budget;
  save(); return t;
}
// Mercados com localização conhecida (para sugerir sem internet)
export function places() { return db.places || (db.places = []); }
export function rememberPlace(name, loc) {
  const key = name.trim().toLowerCase(); if (!key || !loc) return;
  const p = places().find((x) => x.name.toLowerCase() === key);
  if (p) { p.lat = loc.lat; p.lon = loc.lon; } else places().push({ name: name.trim(), lat: loc.lat, lon: loc.lon });
  save();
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
export function exportJSON() {
  db.settings.lastBackup = new Date().toISOString(); save();
  return JSON.stringify({ app: 'compra-clara', exportedAt: new Date().toISOString(), ...db }, null, 1);
}
/** Lê e confere um arquivo de backup sem aplicar. Retorna os dados e um resumo. */
export function parseBackup(text) {
  let d;
  try { d = JSON.parse(text); } catch { throw new Error('o arquivo não é um backup do Compra Clara.'); }
  if (!d || !Array.isArray(d.products) || !Array.isArray(d.trips)) throw new Error('o arquivo não é um backup do Compra Clara.');
  return { data: d, summary: { trips: d.trips.length, products: d.products.length, plans: (d.plans || []).length, exportedAt: d.exportedAt || null } };
}
/** Substitui os dados. Guarda os atuais para poder desfazer. */
export function importJSON(text) {
  const { data } = parseBackup(text);
  delete data.app; delete data.exportedAt;
  localStorage.setItem(KEY + '.antes-restaurar', JSON.stringify(db));
  db = migrate(data); save();
}
export function undoImport() {
  const raw = localStorage.getItem(KEY + '.antes-restaurar'); if (!raw) return false;
  db = migrate(JSON.parse(raw)); save(); localStorage.removeItem(KEY + '.antes-restaurar'); return true;
}

// ---------- Comparações ----------
/** Resumo de cada um dos últimos n meses (mês inteiro), do mais antigo ao atual. */
export function monthStats(n = 6) {
  return monthTotals(n).map((m) => {
    const ts = db.trips.filter((t) => monthKey(tripDate(t)) === m.key);
    const items = ts.reduce((s, t) => s + t.items.length, 0);
    return { ...m, items, avg: ts.length ? round2(m.total / ts.length) : 0 };
  });
}

/** Total do mês atual até hoje e do mês passado até o mesmo dia. */
export function samePeriod() {
  const now = new Date();
  const day = now.getDate();
  const sum = (y, mo) => round2(db.trips.filter((t) => { const d = tripDate(t); return d.getFullYear() === y && d.getMonth() === mo && d.getDate() <= day; })
    .reduce((s, t) => s + tripSpent(t), 0));
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return { day, cur: sum(now.getFullYear(), now.getMonth()), prev: sum(prev.getFullYear(), prev.getMonth()) };
}

/** Idas fechadas ou abertas em ordem de data, da mais nova para a mais antiga. */
export const tripsByDate = () => [...db.trips].sort((a, b) => tripDate(b) - tripDate(a));

function perProduct(t) {
  const m = new Map();
  for (const i of t.items) {
    const k = i.productId || i.name;
    const r = m.get(k) || { key: k, name: i.name, mode: i.mode, qty: 0, weight: 0, total: 0, unitPrice: i.unitPrice };
    r.qty += i.mode === 'kg' ? 0 : i.qty; r.weight += i.mode === 'kg' ? Number(i.weight) || 0 : 0;
    r.total = round2(r.total + itemTotal(i)); r.unitPrice = i.unitPrice;
    m.set(k, r);
  }
  return m;
}

/** Compara a ida A com a ida B (B é a referência, normalmente a anterior). */
export function compareTrips(a, b) {
  const A = perProduct(a), B = perProduct(b);
  const up = [], down = [], same = [], onlyA = [], onlyB = [];
  for (const [k, ra] of A) {
    const rb = B.get(k);
    if (!rb) { onlyA.push(ra); continue; }
    const d = round2(ra.unitPrice - rb.unitPrice);
    const row = { name: ra.name, mode: ra.mode, a: ra.unitPrice, b: rb.unitPrice, diff: d, pct: rb.unitPrice ? d / rb.unitPrice : 0 };
    (d > 0 ? up : d < 0 ? down : same).push(row);
  }
  for (const [k, rb] of B) if (!A.has(k)) onlyB.push(rb);
  up.sort((x, y) => y.pct - x.pct); down.sort((x, y) => x.pct - y.pct);
  const ta = tripSpent(a), tb = tripSpent(b);
  return { ta, tb, diff: round2(ta - tb), itemsA: a.items.length, itemsB: b.items.length, up, down, same, onlyA, onlyB };
}

// ---------- Agenda (idas planejadas) ----------
export const plans = () => (db.plans ||= []);
export function addPlan({ date, time, store, budget, note }) {
  const p = { id: uid(), date, time: time || '', store: (store || '').trim() || 'Mercado', budget: Number(budget) || 0, note: (note || '').trim(), doneTripId: null };
  plans().push(p); save(); return p;
}
export function updatePlan(id, patch) { const p = plans().find((x) => x.id === id); if (p) { Object.assign(p, patch); save(); } }
export function deletePlan(id) { db.plans = plans().filter((x) => x.id !== id); save(); }
/** Data local AAAA-MM-DD (sem fuso UTC). */
export const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function nextPlan() {
  const today = ymd(new Date());
  return plans().filter((p) => !p.doneTripId && p.date >= today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0] || null;
}
