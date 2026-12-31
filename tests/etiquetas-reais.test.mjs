// Texto que o OCR do app leu em fotos reais de etiquetas (de frente, torta, longe, borrada, escura).
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseTag } from '../js/tagparser.js';
import { findLabel, findWhiteLabel, darkPanels, straighten, textSegments } from '../js/label.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/etiquetas-reais.json', import.meta.url)));
const want = { protex: [3.09, '7891024035207'], fralda: [15.39, '7896064475037'], cuscuz: [59.98, '7896444602398'], acucar: [2.99, null],
  bulnez: [6.9, null], azeitona: [4.69, null], champignon: [8.49, null], batata: [17.9, null] };
const from3 = { protex: 2.99, bulnez: 6.49, azeitona: 4.19, champignon: 7.69 };
for (const [name, shots] of Object.entries(fx)) for (const [shot, lines] of Object.entries(shots)) {
  test(`etiqueta real: ${name} (${shot})`, () => {
    const r = parseTag(lines);
    if (name === 'bulnez' && shot === 'blur') return assert.deepEqual(r.options.map((o) => o.price).sort(), [6.49, 6.9]); // condição ilegível: mostra os dois
    assert.equal(r.unitPrice, want[name][0]);
    assert.ok(r.barcode === null || r.barcode === want[name][1], `código errado: ${r.barcode}`);
    if (!from3[name]) assert.equal(r.promo, null); // "EV C/ 2 UN 30,78" não é promoção
    else if (r.promo || shot === 'frame') assert.deepEqual(r.promo, { type: 'apartir', n: 3, price: from3[name] });
  });
}
test('nome da etiqueta sai limpo, sem texto das embalagens', () => {
  assert.equal(parseTag(fx.fralda.frame).name, 'Fralda Geriatrica Geriamax Xg 7un');
  assert.equal(parseTag(fx.cuscuz.frame).name, 'Cuscuzeira Ramos Polida N16');
});
test('mostra todos os preços da etiqueta com a condição, o normal primeiro', () => {
  assert.deepEqual(parseTag(fx.batata.frame).options, [
    { label: 'Normal', price: 17.9 }, { label: 'No app', price: 14.98, member: true }, { label: 'App + cartão', price: 13.9, member: true }]);
  assert.deepEqual(parseTag(fx.champignon.frame).options, [{ label: 'Varejo', price: 8.49 }, { label: 'A partir de 3 un', price: 7.69, qty: 3 }]);
  assert.equal(parseTag(fx.cuscuz.frame).options.length, 1); // caixa, média por kg e imposto não entram
});
test('palavra solta não vira outro produto', () => {
  const catalog = [{ id: 1, name: 'Frango inteiro' }, { id: 2, name: 'Chá' }, { id: 3, name: 'Adoçante' }];
  for (const shot of Object.values(fx.champignon)) assert.equal(parseTag(shot, catalog).product, null);
});
test('cartaz: nome acima da faixa e produto certo do catálogo', () => {
  const catalog = [{ id: 1, name: 'Mel' }, { id: 2, name: 'Açúcar' }];
  assert.equal(parseTag(fx.acucar.frame, catalog).name, 'Acuca Dumel Triturado');
  assert.equal(parseTag(fx.acucar.frame, catalog).product.id, 2);
  assert.equal(parseTag(['DUMEL TRITURADO', 'R$ 2,99'], catalog).product, null); // "DUMEL" não é mel
});
test('só o preço de atacado legível: não usa como preço normal', () => {
  const lines = fx.protex.frame.filter((l) => !/3,09/.test(l.text));
  assert.equal(parseTag(lines).unitPrice, null);
});

function scene() {
  const width = 400, height = 700, data = new Uint8ClampedArray(width * height * 4).fill(120);
  const rect = (x0, y0, x1, y1, rgb) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data.set(rgb, (Math.round(y + x * 0.05) * width + x) * 4); };
  rect(60, 250, 340, 420, [240, 220, 30]);
  for (let i = 0; i < 4; i++) rect(120 + i * 35, 310, 140 + i * 35, 360, [20, 20, 20]);
  rect(20, 580, 150, 640, [240, 220, 30]); // outra etiqueta, no fundo
  return { data, width, height };
}
test('acha a etiqueta central, mesmo inclinada, e separa o texto', () => {
  const img = scene(); const q = findLabel(img);
  [[60, 253], [340, 267], [340, 437], [60, 423]].forEach(([x, y], i) => assert.ok(Math.hypot(q[i][0] - x, q[i][1] - y) < 6, `canto ${i}: ${q[i]}`));
  const segs = textSegments(straighten(img, q));
  assert.equal(segs.length, 1); assert.equal(segs[0].parts.length, 4);
});
test('etiqueta branca: acha a área e lê o quadro preto invertido', () => {
  const width = 400, height = 700, data = new Uint8ClampedArray(width * height * 4);
  const rect = (x0, y0, x1, y1, rgb) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data.set(rgb, (y * width + x) * 4); };
  rect(0, 0, 400, 700, [60, 90, 60]); rect(60, 230, 340, 400, [225, 225, 235]);
  rect(70, 280, 200, 380, [30, 30, 35]);
  for (let i = 0; i < 3; i++) rect(90 + i * 30, 310, 106 + i * 30, 355, [225, 225, 235]);
  const img = { data, width, height }, q = findWhiteLabel(img);
  assert.ok(Math.abs(q[0][0] - 60) < 8 && Math.abs(q[0][1] - 230) < 8 && Math.abs(q[2][0] - 340) < 8 && Math.abs(q[2][1] - 400) < 8, String(q));
  const panels = darkPanels(straighten(img, q));
  assert.equal(panels.length, 1);
  assert.equal(textSegments(panels[0])[0].parts.length, 3);
});
test('centavos pequenos no alto ficam ligados ao número grande', () => {
  const width = 1400, height = 370, gray = new Uint8ClampedArray(width * height).fill(255);
  const rect = (x0, y0, x1, y1) => { for (let y = y0; y < y1; y++) gray.fill(0, y * width + x0, y * width + x1); };
  rect(510, 40, 650, 325); rect(710, 35, 780, 175); rect(800, 35, 870, 175);
  const segs = textSegments({ gray, width, height });
  assert.equal(segs.length, 1); assert.equal(segs[0].cents.parts.length, 2);
});
test('imagem sem etiqueta amarela devolve null', () => {
  assert.equal(findLabel({ data: new Uint8ClampedArray(200 * 300 * 4).fill(200), width: 200, height: 300 }), null);
});
