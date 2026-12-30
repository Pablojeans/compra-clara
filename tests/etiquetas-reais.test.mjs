// Texto que o OCR do app leu em fotos reais de etiquetas (de frente, torta, longe, borrada, escura).
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseTag } from '../js/tagparser.js';
import { findLabel, straighten, textSegments } from '../js/label.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/etiquetas-reais.json', import.meta.url)));
const want = { protex: [3.09, '7891024035207'], fralda: [15.39, '7896064475037'], cuscuz: [59.98, '7896444602398'] };
for (const [name, shots] of Object.entries(fx)) for (const [shot, lines] of Object.entries(shots)) {
  test(`etiqueta real: ${name} (${shot})`, () => {
    const r = parseTag(lines);
    assert.equal(r.unitPrice, want[name][0]);
    assert.ok(r.barcode === null || r.barcode === want[name][1], `código errado: ${r.barcode}`);
    if (name !== 'protex') assert.equal(r.promo, null); // "EV C/ 2 UN 30,78" não é promoção
    else if (shot !== 'blur') assert.deepEqual(r.promo, { type: 'apartir', n: 3, price: 2.99 });
  });
}
test('nome da etiqueta sai limpo, sem texto das embalagens', () => {
  assert.equal(parseTag(fx.fralda.frame).name, 'Fralda Geriatrica Geriamax Xg 7un');
  assert.equal(parseTag(fx.cuscuz.frame).name, 'Cuscuzeira Ramos Polida N16');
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
test('imagem sem etiqueta amarela devolve null', () => {
  assert.equal(findLabel({ data: new Uint8ClampedArray(200 * 300 * 4).fill(200), width: 200, height: 300 }), null);
});
