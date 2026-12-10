import test from 'node:test';
import assert from 'node:assert/strict';
import { distance, fmtDist, nearKnown, parseOverpass } from '../js/places.js';

const here = { lat: -5.8100, lon: -35.2050 };
test('distância aproximada em metros', () => {
  const d = distance(here, { lat: -5.8100, lon: -35.2041 }); // ~100 m
  assert.ok(d > 90 && d < 110, String(d));
  assert.equal(fmtDist(84), '80 m'); assert.equal(fmtDist(1530), '1,5 km');
});
test('mercado já usado perto aparece primeiro', () => {
  const r = nearKnown(here, [{ name: 'Longe', lat: -5.9, lon: -35.3 }, { name: 'Perto', lat: -5.8101, lon: -35.2051 }]);
  assert.deepEqual(r.map((p) => p.name), ['Perto']);
});
test('lê resposta do OpenStreetMap sem repetir e ordena por distância', () => {
  const json = { elements: [
    { type: 'node', lat: -5.812, lon: -35.205, tags: { name: 'Mercado B' } },
    { type: 'way', center: { lat: -5.8102, lon: -35.2050 }, tags: { name: 'Mercado A', branch: 'Centro' } },
    { type: 'node', lat: -5.820, lon: -35.205, tags: { name: 'Mercado B' } },
    { type: 'node', lat: -5.811, lon: -35.205, tags: {} },
  ] };
  const r = parseOverpass(json, here);
  assert.deepEqual(r.map((p) => p.name), ['Mercado A Centro', 'Mercado B']);
  assert.ok(r[1].dist < 300);
});
