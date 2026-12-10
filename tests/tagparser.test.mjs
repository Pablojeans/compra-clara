import { parseTag } from '../js/tagparser.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
const cat = [{id:1,name:'Leite integral'},{id:2,name:'Arroz branco 5kg'},{id:3,name:'Banana prata'},{id:4,name:'Café em pó'},{id:5,name:'Iogurte natural'}];
const cases = [
  [['LEITE INTEGRAL ITALAC 1L','R$ 10,00','LEVE 3 POR R$ 25,00'], r=>{assert.equal(r.unitPrice,10);assert.deepEqual(r.promo,{type:'leve',n:3,price:25});assert.equal(r.product?.id,1);}],
  [['CAFE EM PO PILAO 500G','R$ 21,90','PRECO POR KG R$ 43,80'], r=>{assert.equal(r.unitPrice,21.9);assert.equal(r.promo,null);assert.equal(r.mode,'un');assert.equal(r.product?.id,4);}],
  [['BANANA PRATA','R$ 6,99 KG'], r=>{assert.equal(r.mode,'kg');assert.equal(r.unitPrice,6.99);}],
  [['IOGURTE NATURAL','R$ 3,49','A PARTIR DE 3 UN R$ 2,98 CADA'], r=>{assert.equal(r.unitPrice,3.49);assert.deepEqual(r.promo,{type:'apartir',n:3,price:2.98});}],
  [['ARROZ BRANCO TIO JOAO','LEVE 3 PAGUE 2','R$ 27,90'], r=>{assert.equal(r.unitPrice,27.9);assert.deepEqual(r.promo,{type:'pague',n:3,pay:2});}],
  [['ARROZ BRANCO','R$ 1O,99','7891234567895'], r=>{assert.equal(r.unitPrice,10.99);assert.equal(r.barcode,'7891234567895');}],
  [[{text:'OFERTA',height:20},{text:'LEITE INTEGRAL',height:30},{text:'R$ 4,79',height:90},{text:'R$ 4,79/L',height:15}], r=>{assert.equal(r.unitPrice,4.79);}],
  [['LEITE INTEGRAL','LEVANDO 3 UN R$ 4,29 CADA','R$ 4,99'], r=>{assert.equal(r.unitPrice,4.99);assert.equal(r.promo.type,'apartir');}],
  [['LEITE INTEGRAL','3 POR R$ 12,00'], r=>{assert.equal(r.unitPrice,4);assert.deepEqual(r.promo,{type:'leve',n:3,price:12});}],
];
for (const [lines, check] of cases) test('etiqueta: ' + lines.map((l) => (typeof l === 'string' ? l : l.text)).join(' | '), () => check(parseTag(lines, cat)));
test('nome com erro do OCR ainda acha o produto certo', () => {
  assert.equal(parseTag(['ITE INTEGRAL 1L', 'R$ 10,00'], [...cat, { id: 9, name: 'Frango inteiro' }]).product?.id, 1);
});
test('etiqueta sem preço não inventa valor', () => {
  assert.equal(parseTag(['LEITE INTEGRAL'], cat).unitPrice, null);
});
