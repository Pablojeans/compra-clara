import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itemTotal, promoHint, promoLabel, round2 } from '../js/pricing.js';

const un = (o) => ({ mode: 'un', qty: 1, unitPrice: 10, promo: null, ...o });

test('preço simples por unidade', () => {
  assert.equal(itemTotal(un({ qty: 3, unitPrice: 4.99 })), 14.97);
  assert.equal(itemTotal(un({ qty: 0 })), 0);
});

test('leve N por R$ X: só os grupos completos têm desconto', () => {
  const promo = { type: 'leve', n: 3, price: 25 };
  assert.equal(itemTotal(un({ qty: 2, promo })), 20);
  assert.equal(itemTotal(un({ qty: 3, promo })), 25);
  assert.equal(itemTotal(un({ qty: 4, promo })), 35);
  assert.equal(itemTotal(un({ qty: 6, promo })), 50);
});

test('leve N pague M', () => {
  const promo = { type: 'pague', n: 3, pay: 2 };
  assert.equal(itemTotal(un({ qty: 3, unitPrice: 27.9, promo })), 55.8);
  assert.equal(itemTotal(un({ qty: 5, unitPrice: 27.9, promo })), 111.6);
});

test('a partir de N unidades, todas saem pelo preço de atacado', () => {
  const promo = { type: 'apartir', n: 3, price: 2.98 };
  assert.equal(itemTotal(un({ qty: 2, unitPrice: 3.49, promo })), 6.98);
  assert.equal(itemTotal(un({ qty: 3, unitPrice: 3.49, promo })), 8.94);
});

test('vendido por kg usa o peso', () => {
  assert.equal(itemTotal({ mode: 'kg', weight: 1.234, unitPrice: 6.99 }), 8.63);
  assert.equal(itemTotal({ mode: 'kg', weight: 0, unitPrice: 6.99 }), 0);
});

test('dica para ativar a promoção', () => {
  assert.equal(promoHint(un({ qty: 1, promo: { type: 'leve', n: 3, price: 25 } })), 'Leve mais 2 para ativar a promoção');
  assert.equal(promoHint(un({ qty: 3, promo: { type: 'leve', n: 3, price: 25 } })), '');
  assert.match(promoLabel({ type: 'leve', n: 3, price: 25 }), /Leve 3 por R\$\s?25,00/);
});

test('arredondamento em centavos', () => {
  assert.equal(round2(0.1 + 0.2), 0.3);
  assert.equal(itemTotal(un({ qty: 3, unitPrice: 0.1 })), 0.3);
});
