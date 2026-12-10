import { test } from 'node:test';
import assert from 'node:assert/strict';

// localStorage de mentira para rodar fora do navegador
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };

const S = await import('../js/store.js');
const { mergeSeed, seedProducts } = await import('../js/seed.js');

const P = (name) => S.products().find((p) => p.name === name);

test('catálogo inicial sem nomes repetidos', () => {
  const names = seedProducts().map((p) => p.name.toLowerCase());
  assert.equal(new Set(names).size, names.length);
  assert.ok(names.length >= 300);
});

test('ampliar o catálogo não duplica e mantém produtos do usuário', () => {
  const old = seedProducts().slice(0, 100).concat([{ id: 'meu', name: 'Meu produto', category: 'Outros', mode: 'un', barcodes: [] }]);
  const added = mergeSeed(old);
  assert.equal(old.length, seedProducts().length + 1);
  assert.ok(added > 0);
  assert.ok(old.some((p) => p.id === 'meu'));
});

test('compra: total previsto soma promoções e junta o mesmo item', () => {
  const t = S.startTrip({ store: 'Mar Vermelho', budget: 100 });
  const leite = P('Leite integral');
  const promo = { type: 'leve', n: 3, price: 25 };
  S.addItem(t.id, { productId: leite.id, name: leite.name, mode: 'un', qty: 2, unitPrice: 10, promo });
  S.addItem(t.id, { productId: leite.id, name: leite.name, mode: 'un', qty: 1, unitPrice: 10, promo });
  assert.equal(t.items.length, 1);
  assert.equal(S.tripTotal(t), 25);
  S.closeTrip(t.id, 26);
  assert.equal(S.tripSpent(t), 26); // vale o valor cobrado no caixa
});

test('comparar idas: preços que subiram, baixaram e itens só numa ida', () => {
  const arroz = P('Arroz branco'), cafe = P('Café em pó'), sab = P('Sabonete');
  const a = S.startTrip({ store: 'X' }); S.addItem(a.id, { productId: arroz.id, name: arroz.name, mode: 'un', qty: 1, unitPrice: 25.9 }); S.addItem(a.id, { productId: cafe.id, name: cafe.name, mode: 'un', qty: 1, unitPrice: 21.9 }); S.closeTrip(a.id);
  const b = S.startTrip({ store: 'X' }); S.addItem(b.id, { productId: arroz.id, name: arroz.name, mode: 'un', qty: 1, unitPrice: 27.9 }); S.addItem(b.id, { productId: cafe.id, name: cafe.name, mode: 'un', qty: 1, unitPrice: 19.9 }); S.addItem(b.id, { productId: sab.id, name: sab.name, mode: 'un', qty: 1, unitPrice: 2.5 }); S.closeTrip(b.id);
  const c = S.compareTrips(b, a);
  assert.deepEqual(c.up.map((r) => r.name), ['Arroz branco']);
  assert.deepEqual(c.down.map((r) => r.name), ['Café em pó']);
  assert.deepEqual(c.onlyA.map((r) => r.name), ['Sabonete']);
  assert.equal(c.diff, 2.5);
});

test('mês a mês soma o mês inteiro', () => {
  const m = S.monthStats(6);
  assert.equal(m.length, 6);
  assert.equal(m[5].trips, S.trips().length);
  assert.equal(m[5].total, Math.round(S.trips().reduce((s, t) => s + S.tripSpent(t), 0) * 100) / 100);
});

test('backup: exporta, recusa arquivo errado, restaura e desfaz', () => {
  const json = S.exportJSON();
  const { summary } = S.parseBackup(json);
  assert.equal(summary.trips, S.trips().length);
  assert.throws(() => S.parseBackup('{"x":1}'));
  assert.throws(() => S.parseBackup('não é json'));
  const before = S.trips().length;
  S.importJSON(JSON.stringify({ products: [], trips: [] }));
  assert.equal(S.trips().length, 0);
  assert.ok(S.undoImport());
  assert.equal(S.trips().length, before);
});

test('agenda: próxima ida ignora passadas e já feitas', () => {
  const today = S.ymd(new Date());
  const tomorrow = S.ymd(new Date(Date.now() + 864e5));
  S.addPlan({ date: '2000-01-01', store: 'Antiga' });
  const p = S.addPlan({ date: tomorrow, time: '10:00', store: 'Amanhã' });
  assert.equal(S.nextPlan().id, p.id);
  S.addPlan({ date: today, time: '08:00', store: 'Hoje' });
  assert.equal(S.nextPlan().store, 'Hoje');
});

test('lembra a localização do mercado ao começar a compra', async () => {
  const S = await import('../js/store.js');
  S.startTrip({ store: 'Mercado Teste', budget: 0, loc: { lat: -5.81, lon: -35.2 } });
  const p = S.places().find((x) => x.name === 'Mercado Teste');
  assert.ok(p && p.lat === -5.81);
});
