// Mercados perto de você: localização do celular + dados abertos do OpenStreetMap (sem IA).
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

export function distance(a, b) {
  const R = 6371000, rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function fmtDist(m) {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
}

// Mercados que você já usou, do mais perto para o mais longe
export function nearKnown(loc, places, max = 300) {
  return places.map((p) => ({ ...p, dist: distance(loc, p), known: true }))
    .filter((p) => p.dist <= max).sort((a, b) => a.dist - b.dist);
}

export function overpassQuery(loc, radius = 3000) {
  return `[out:json][timeout:15];nwr(around:${radius},${loc.lat},${loc.lon})["shop"~"^(supermarket|wholesale)$"]["name"];out center 40;`;
}

// Converte a resposta do OpenStreetMap numa lista limpa, sem repetir nomes
export function parseOverpass(json, loc) {
  const seen = new Map();
  for (const el of json.elements || []) {
    const lat = el.lat ?? el.center?.lat, lon = el.lon ?? el.center?.lon;
    const name = (el.tags?.name || '').trim();
    if (!name || lat == null) continue;
    const label = el.tags.branch && !name.includes(el.tags.branch) ? `${name} ${el.tags.branch}` : name;
    const p = { name: label, lat, lon, dist: distance(loc, { lat, lon }) };
    const old = seen.get(label.toLowerCase());
    if (!old || p.dist < old.dist) seen.set(label.toLowerCase(), p);
  }
  return [...seen.values()].sort((a, b) => a.dist - b.dist);
}

export async function fetchNearby(loc, radius = 3000) {
  const body = 'data=' + encodeURIComponent(overpassQuery(loc, radius));
  let lastErr;
  for (const url of OVERPASS) {
    try {
      const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), 12000);
      const res = await fetch(url, { method: 'POST', body, signal: ctrl.signal, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
      clearTimeout(tm);
      if (res.ok) return parseOverpass(await res.json(), loc);
      lastErr = new Error('HTTP ' + res.status);
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

export function getPosition() {
  return new Promise((ok, fail) => {
    if (!navigator.geolocation) return fail(new Error('sem-gps'));
    navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }),
      fail, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  });
}

export async function locationGranted() {
  try { return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted'; } catch { return false; }
}
