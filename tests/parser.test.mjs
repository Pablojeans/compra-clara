import { parseTag } from '../js/tagparser.js';
import { itemTotal } from '../js/pricing.js';
import assert from 'node:assert/strict';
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
let ok=0;
for (const [lines,check] of cases){ const r=parseTag(lines,cat); try{check(r);ok++;}catch(e){console.log('FAIL',lines,JSON.stringify(r),e.message);} }
assert.equal(itemTotal({mode:'un',qty:3,unitPrice:10,promo:{type:'leve',n:3,price:25}}),25);
assert.equal(itemTotal({mode:'un',qty:4,unitPrice:10,promo:{type:'leve',n:3,price:25}}),35);
assert.equal(itemTotal({mode:'un',qty:3,unitPrice:27.9,promo:{type:'pague',n:3,pay:2}}),55.8);
assert.equal(itemTotal({mode:'un',qty:3,unitPrice:3.49,promo:{type:'apartir',n:3,price:2.98}}),8.94);
assert.equal(itemTotal({mode:'kg',weight:1.234,unitPrice:6.99}),8.63);
console.log(`${ok}/${cases.length} parser ok, pricing ok`);
