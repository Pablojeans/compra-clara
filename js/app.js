import * as S from './store.js';
import { CATEGORIES } from './seed.js';
import { itemTotal, fmt, promoLabel, promoHint, round2 } from './pricing.js';
import { parseTag, normalize } from './tagparser.js';
import * as Cam from './camera.js';
import * as Geo from './places.js';

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => { const n = parseFloat(String(v ?? '').replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const numIn = (v) => (v ? String(v).replace('.', ',') : '');
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTHS_LONG = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
// Preço no jeito de etiqueta de mercado: R$ pequeno, reais grandes, centavos no alto
const fmtTag = (v) => { const [r, c] = fmt(v).replace(/^R\$\s?/, '').split(','); return `<span class="tagnum"><small>R$</small>${r}<sup>,${c}</sup></span>`; };
const dateBR = (d) => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const timeBR = (d) => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

const ICON = {
  barcode: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M10 8v8M13 8v8M17 8v8"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 3H4a1 1 0 0 0-1 1v10.5l8.8 8.8a1.5 1.5 0 0 0 2.1 0l8.4-8.4a1.5 1.5 0 0 0 0-2.1z"/><circle cx="8" cy="8" r="1.6"/></svg>',
  pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
};

const APP_VERSION = '17';
let tab = 'inicio';

// ================= Navegação =================
function go(t) {
  tab = t;
  $$('.tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.tab === t));
  render();
  window.scrollTo(0, 0);
}
$$('.tabbar button').forEach((b) => b.addEventListener('click', () => go(b.dataset.tab)));

function render() {
  const now = new Date();
  $('#month-chip').textContent = now.toLocaleDateString('pt-BR', { month: 'long' });
  const v = $('#view');
  if (tab === 'inicio') v.innerHTML = viewInicio();
  if (tab === 'compra') v.innerHTML = viewCompra();
  if (tab === 'precos') v.innerHTML = viewPrecos();
  if (tab === 'catalogo') v.innerHTML = viewCatalogo();
  if (tab === 'agenda') v.innerHTML = viewAgenda();
  bind(v);
  if (tab === 'compra' && !S.currentTrip() && !near.status) Geo.locationGranted().then((ok) => ok && findNearby());
}

// ================= Mercados perto =================
const PIN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>';
let near = { status: '', loc: null, at: 0, list: [], err: '' };

function nearHTML() {
  if (!near.status) return `<button class="link near-btn" data-near="find">${PIN} Usar minha localização</button>`;
  if (near.status === 'busy') return `<p class="near-msg">${PIN} Procurando mercados perto de você…</p>`;
  if (near.status === 'erro') return `<p class="near-msg">${esc(near.err)}</p><button class="link near-btn" data-near="find">Tentar de novo</button>`;
  const pick = near.list.find((p) => p.known || p.dist <= 150);
  const typed = ($('#n-store')?.value || '').trim().toLowerCase();
  const ask = pick && pick.name.toLowerCase() !== typed ? `<div class="near-ask"><div>Você está no <b>${esc(pick.name)}</b>?</div><button class="btn olive" data-near-pick="${esc(pick.name)}">Sim</button></div>` : '';
  const others = near.list.filter((p) => p !== pick).sort((a, b) => a.dist - b.dist).slice(0, 6);
  return `${ask}${others.length ? `<p class="near-msg">Mercados perto de você</p><div class="near-list">${others.map((p) =>
    `<button class="near-chip" data-near-pick="${esc(p.name)}"><b>${esc(p.name)}</b><small>${Geo.fmtDist(p.dist)}${p.known ? ' · já usado' : ''}</small></button>`).join('')}</div>` : ''}
    ${!near.list.length ? `<p class="near-msg">Nenhum mercado encontrado por perto. Digite o nome acima.</p>` : ''}
    ${near.osmFail ? `<p class="near-msg">Sem internet para buscar outros mercados. Mostrando só os que você já usou.</p>` : ''}`;
}

function paintNear() { const box = $('#near'); if (box) { box.innerHTML = nearHTML(); bindNear(box); } }
function bindNear(box) {
  $$('[data-near="find"]', box).forEach((el) => el.addEventListener('click', findNearby));
  $$('[data-near-pick]', box).forEach((el) => el.addEventListener('click', () => { $('#n-store').value = el.dataset.nearPick; paintNear(); }));
}

async function findNearby() {
  near = { status: 'busy', loc: null, at: 0, list: [], err: '' }; paintNear();
  let loc;
  try { loc = await Geo.getPosition(); }
  catch (e) {
    near.status = 'erro';
    near.err = e && e.code === 1 ? 'A localização está bloqueada. Libere nas permissões do navegador para este site.' : 'Não deu para pegar a localização agora.';
    return paintNear();
  }
  near.loc = loc; near.at = Date.now();
  const known = Geo.nearKnown(loc, S.places(), 300);
  let osm = [];
  try { osm = await Geo.fetchNearby(loc, 3000); } catch { near.osmFail = true; }
  const names = new Set(known.map((p) => p.name.toLowerCase()));
  near.list = [...known, ...osm.filter((p) => !names.has(p.name.toLowerCase()))];
  near.status = 'ok'; paintNear();
}

// ================= Início =================
function viewInicio() {
  const months = S.monthTotals(6);
  const cur = months[5], prev = months[4];
  const trip = S.currentTrip();
  const diff = round2(cur.total - prev.total);
  const max = Math.max(1, ...months.map((m) => m.total));
  const now = new Date();
  const curTrips = S.trips().filter((t) => S.monthKey(S.tripDate(t)) === cur.key);
  const itemsCount = curTrips.reduce((s, t) => s + t.items.length, 0);

  return `
  <p class="eyebrow">${esc(cap(now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })))}</p>
  <h1>Visão do mês</h1>
  <p class="sub">${pl(curTrips.length, 'ida', 'idas')} ao mercado · ${pl(itemsCount, 'item', 'itens')}</p>
  ${homeHero(months)}

  ${(() => { const np = S.nextPlan(); return np && !trip ? `<div class="card tap" data-plan="${np.id}" style="border-color:var(--navy)"><small class="badge">Próxima ida</small>
      <div class="row between" style="margin-top:6px"><div><h2>${esc(np.store)}</h2><span class="sub">${esc(planWhen(np))}</span></div>${np.budget ? `<b>${fmt(np.budget)}</b>` : ''}</div></div>` : ''; })()}
  ${trip ? `
    <div class="card tap" data-go="compra" style="border-color:var(--olive)">
      <div class="row between"><div><small class="badge">Compra em andamento</small><h2 style="margin-top:6px">${esc(trip.store)}</h2>
      <span class="sub">${trip.items.length} itens</span></div><b class="trip-total">${fmtTag(S.tripTotal(trip))}</b></div>
    </div>` : `
    <button class="btn primary big block" data-go="compra" style="margin-bottom:14px">${ICON.barcode.replace('<svg', '<svg width="22" height="22"')} Começar compra</button>`}

  ${homeChart(months)}

  <div class="card">
    <h2>Idas ao mercado</h2>
    <p class="sub">Mês atual</p>
    ${curTrips.length ? `<ul class="list">${curTrips.map(tripRow).join('')}</ul>` : '<p class="empty">Nenhuma compra registrada neste mês.</p>'}
  </div>
  ${olderTrips(cur.key)}
  ${backupCard()}
  `;
}

function backupCard() {
  const last = S.data().settings.lastBackup;
  const days = last ? Math.floor((Date.now() - new Date(last)) / 864e5) : null;
  const late = S.trips().length && (days == null || days > 30);
  return `<div class="card" ${late ? 'style="border-color:var(--amber)"' : ''}>
    <h2>Backup dos seus dados</h2>
    <p class="sub">Compras, produtos, preços e agenda ficam só neste celular. Salve um arquivo no Drive, no WhatsApp ou onde preferir.
      ${last ? `Último backup: ${new Date(last).toLocaleDateString('pt-BR')}.` : 'Nenhum backup feito ainda.'}</p>
    ${late ? '<p class="hint" style="margin:-4px 0 10px">Faz tempo sem backup. Vale salvar agora.</p>' : ''}
    <div class="f-row"><button class="btn primary" data-act="export">Fazer backup</button>
    <label class="btn">Restaurar<input type="file" id="import" accept="application/json,.json" hidden></label></div>
  </div>`;
}

function tripRow(t) {
  const total = S.tripTotal(t);
  const paidInfo = t.paid != null && Math.abs(t.paid - total) >= 0.01
    ? `<span class="badge warn">caixa ${fmt(t.paid)}</span>` : '';
  return `<li class="tap" data-trip="${t.id}">
    <div class="grow"><div class="name">${esc(t.store)} ${t.closedAt ? '' : '<span class="badge">em andamento</span>'}</div>
    <div class="meta">${dateBR(t.startedAt)} · ${timeBR(t.startedAt)} · ${t.items.length} itens ${paidInfo}</div></div>
    <div class="price">${fmt(S.tripSpent(t))}</div></li>`;
}

function olderTrips(curKey) {
  const older = S.trips().filter((t) => S.monthKey(S.tripDate(t)) !== curKey).slice(0, 12);
  if (!older.length) return '';
  return `<div class="card"><h2>Compras anteriores</h2><ul class="list">${older.map(tripRow).join('')}</ul></div>`;
}

// ================= Compra =================
function viewCompra() {
  const t = S.currentTrip();
  if (!t) {
    const st = S.data().settings;
    const stores = [...new Set(S.trips().map((x) => x.store))];
    return `
    <h1>Nova compra</h1>
    <p class="sub">Registre os itens enquanto enche o carrinho e veja o total antes do caixa.</p>
    <div class="card">
      <label class="f" for="n-store">Supermercado</label>
      <input id="n-store" class="input" list="stores" value="${esc(st.lastStore)}" placeholder="Ex.: Mar Vermelho">
      <datalist id="stores">${stores.map((s) => `<option value="${esc(s)}">`).join('')}</datalist>
      <div id="near">${nearHTML()}</div>
      <label class="f" for="n-budget">Orçamento para esta compra (opcional)</label>
      <input id="n-budget" class="input" inputmode="decimal" placeholder="R$ 0,00" value="${st.defaultBudget ? numIn(st.defaultBudget) : ''}">
      <button class="btn primary big block" data-act="start" style="margin-top:16px">Começar compra</button>
    </div>`;
  }

  const total = S.tripTotal(t);
  const budget = t.budget || 0;
  const pct = budget ? Math.min(100, (total / budget) * 100) : 0;
  const level = !budget ? '' : total > budget ? 'over' : pct >= 85 ? 'warn' : '';

  return `
  <div class="total-card">
    <div class="row between"><small class="clip">${esc(t.store)} · ${pl(t.items.length, 'item', 'itens')}</small>
      <button class="link" style="color:#b9cc7d" data-act="budget">${budget ? 'Orçamento ' + fmt(budget) : 'Definir orçamento'}</button></div>
    <div class="big">${fmtTag(total)}</div>
    <small>Total previsto no caixa</small>
    ${budget ? `<div class="meter ${level}"><i style="width:${pct}%"></i></div>
      <small>${total <= budget ? 'Restam ' + fmt(budget - total) : 'Passou ' + fmt(total - budget) + ' do orçamento'}</small>` : ''}
    ${level === 'over' ? '<div class="alert">Você passou do orçamento.</div>' : level === 'warn' ? '<div class="alert warn">Atenção: perto do limite do orçamento.</div>' : ''}
  </div>

  <div class="actions3">
    <button class="btn" data-act="scan">${ICON.barcode}Código</button>
    <button class="btn" data-act="tag">${ICON.tag}Etiqueta</button>
    <button class="btn" data-act="manual">${ICON.pen}Digitar</button>
  </div>

  <div class="card">
    ${t.items.length ? `<ul class="list">${t.items.map(itemRow).join('')}</ul>` : '<p class="empty">Carrinho vazio. Leia o código de barras ou fotografe a etiqueta do primeiro produto.</p>'}
  </div>
  <button class="btn olive big block" data-act="finish" ${t.items.length ? '' : 'disabled'}>Finalizar compra</button>
  <div style="text-align:center;margin-top:18px"><button class="link danger-link" data-act="cancel-trip">Descartar esta compra</button></div>
  `;
}

function itemRow(i) {
  const hint = promoHint(i);
  const qtyCtl = i.mode === 'kg'
    ? `<span class="meta">${String(i.weight).replace('.', ',')} kg</span>`
    : `<span class="stepper"><button data-dec="${i.id}" aria-label="Menos">−</button><span>${i.qty}</span><button data-inc="${i.id}" aria-label="Mais">+</button></span>`;
  return `<li>
    <div class="grow tap" data-edit="${i.id}">
      <div class="name">${esc(i.name)}</div>
      <div class="meta">${fmt(i.unitPrice)}${i.mode === 'kg' ? '/kg' : ' un'} ${i.promo ? `· <span class="badge">${esc(promoLabel(i.promo))}</span>` : ''}</div>
      ${hint ? `<div class="hint">${esc(hint)}</div>` : ''}
    </div>
    ${qtyCtl}
    <div class="price" style="min-width:76px;text-align:right">${fmt(itemTotal(i))}</div>
  </li>`;
}

// ================= Preços =================
function viewPrecos() {
  const months = S.monthTotals(2);
  const [prev, cur] = months;
  // Totais por categoria nos dois meses
  const byCat = {};
  for (const t of S.trips()) {
    const k = S.monthKey(S.tripDate(t));
    if (k !== cur.key && k !== prev.key) continue;
    for (const i of t.items) {
      const p = S.productById(i.productId);
      const c = p?.category || 'Outros';
      byCat[c] ||= { cur: 0, prev: 0 };
      byCat[c][k === cur.key ? 'cur' : 'prev'] += itemTotal(i);
    }
  }
  const cats = Object.entries(byCat).sort((a, b) => b[1].cur - a[1].cur);

  // Produtos com mais de um preço registrado
  const rows = [];
  for (const p of S.products()) {
    const h = S.priceHistory(p.id);
    if (!h.length) continue;
    const last = h[h.length - 1];
    const first = h.find((x) => x.mode === last.mode) || h[0];
    const change = first.unitPrice ? (last.unitPrice - first.unitPrice) / first.unitPrice : 0;
    rows.push({ p, last, first, change, n: h.length });
  }
  rows.sort((a, b) => Math.abs(b.change) - Math.abs(a.change));

  const stats = S.monthStats(6);
  const sp = S.samePeriod();
  const tlist = S.tripsByDate().slice(0, 15);
  const spDiff = round2(sp.cur - sp.prev);

  return `
  <h1>Comparar</h1>
  <p class="sub">Meses inteiros, idas ao mercado e preços de cada produto.</p>

  <div class="card">
    <h2>Mês a mês</h2>
    <p class="sub">Cada linha é o mês inteiro</p>
    <table class="cmp"><tr><th>Mês</th><th>Idas</th><th>Itens</th><th>Total</th><th>Var.</th></tr>
    ${stats.slice().reverse().map((m, i, arr) => { const p = arr[i + 1]; const d = p && p.total ? (m.total - p.total) / p.total : null;
      return `<tr><td>${MONTHS[m.date.getMonth()]}/${String(m.date.getFullYear()).slice(2)}</td><td>${m.trips}</td><td>${m.items}</td><td><b>${fmt(m.total)}</b></td><td class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d == null || !m.total ? '—' : (d > 0 ? '▲' : '▼') + ' ' + Math.abs(d * 100).toFixed(0) + '%'}</td></tr>`; }).join('')}
    </table>
    <p class="sub" style="margin:12px 0 0">Até o dia ${sp.day}: <b>${fmt(sp.cur)}</b> neste mês e <b>${fmt(sp.prev)}</b> no mesmo período de ${MONTHS_LONG[prev.date.getMonth()]}
      ${sp.prev ? `<span class="${spDiff > 0 ? 'up' : 'down'}">(${spDiff > 0 ? '+' : ''}${fmt(spDiff)})</span>` : ''}</p>
  </div>

  <div class="card">
    <h2>Idas ao mercado</h2>
    <p class="sub">Diferença para a ida anterior no mesmo mercado. Toque para comparar item a item.</p>
    ${tlist.length ? `<ul class="list">${tlist.map((t, i) => { const prev = prevSameStore(t); const d = prev ? round2(S.tripSpent(t) - S.tripSpent(prev)) : null;
      return `<li class="tap" data-cmp="${t.id}"><div class="grow"><div class="name">${esc(t.store)}</div><div class="meta">${dateBR(t.startedAt)} · ${t.items.length} itens</div></div>
      <div style="text-align:right"><div class="price">${fmt(S.tripSpent(t))}</div>${d != null ? `<div class="meta ${d > 0 ? 'up' : 'down'}">${d > 0 ? '+' : ''}${fmt(d)} vs ${dateBR(prev.startedAt)}</div>` : '<div class="meta">primeira neste mercado</div>'}</div></li>`; }).join('')}</ul>`
      : '<p class="empty">As idas aparecem aqui conforme você registra compras.</p>'}
  </div>

  <div class="card">
    <h2>Por categoria</h2>
    <p class="sub">${MONTHS[prev.date.getMonth()]} × ${MONTHS[cur.date.getMonth()]}</p>
    ${cats.length ? `<table class="cmp"><tr><th>Categoria</th><th>${MONTHS[prev.date.getMonth()]}</th><th>${MONTHS[cur.date.getMonth()]}</th><th>Dif.</th></tr>
      ${cats.map(([c, v]) => { const d = v.cur - v.prev; return `<tr><td>${esc(c)}</td><td>${fmt(v.prev)}</td><td>${fmt(v.cur)}</td><td class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '+' : ''}${fmt(d)}</td></tr>`; }).join('')}
      <tr><td><b>Total</b></td><td><b>${fmt(prev.total)}</b></td><td><b>${fmt(cur.total)}</b></td><td class="${cur.total - prev.total > 0 ? 'up' : 'down'}"><b>${cur.total - prev.total > 0 ? '+' : ''}${fmt(cur.total - prev.total)}</b></td></tr></table>`
      : '<p class="empty">Ainda sem compras nestes dois meses.</p>'}
  </div>
  <div class="card">
    <h2>Variação de preço por produto</h2>
    <p class="sub">Do primeiro ao último preço registrado</p>
    ${rows.length ? `<ul class="list">${rows.map((r) => `<li class="tap" data-hist="${r.p.id}">
      <div class="grow"><div class="name">${esc(r.p.name)}</div><div class="meta">${pl(r.n, 'registro', 'registros')} · último em ${esc(r.last.store)}, ${dateBR(r.last.date)}</div></div>
      <div style="text-align:right"><div class="price">${fmt(r.last.unitPrice)}${r.last.mode === 'kg' ? '/kg' : ''}</div>
      ${r.n > 1 && r.change ? `<div class="meta ${r.change > 0 ? 'up' : 'down'}">${r.change > 0 ? '▲' : '▼'} ${Math.abs(r.change * 100).toFixed(0)}%</div>` : `<div class="meta">${r.n > 1 ? 'sem mudança' : '1º registro'}</div>`}</div></li>`).join('')}</ul>`
      : '<p class="empty">Os preços aparecem aqui conforme você registra compras.</p>'}
  </div>`;
}

// ================= Catálogo =================
let catQuery = '';
function viewCatalogo() {
  const q = normalize(catQuery);
  const prods = S.products().filter((p) => !q || normalize(p.name + ' ' + p.category).includes(q));
  const groups = {};
  prods.forEach((p) => (groups[p.category] ||= []).push(p));
  const order = [...CATEGORIES, ...Object.keys(groups).filter((c) => !CATEGORIES.includes(c))];
  return `
  <h1>Catálogo</h1>
  <p class="sub">${S.products().length} produtos. Toque para editar ou ligar um código de barras.</p>
  <div class="search"><input id="cat-q" class="input" placeholder="Buscar produto ou categoria" value="${esc(catQuery)}"></div>
  <button class="btn primary block" data-act="new-product" style="margin-bottom:6px">+ Novo produto</button>
  ${order.filter((c) => groups[c]).map((c) => `
    <div class="cat-h"><span>${esc(c)}</span><span class="badge">${groups[c].length}</span></div>
    <div class="card" style="padding:4px 14px"><ul class="list">${groups[c].sort((a, b) => a.name.localeCompare(b.name)).map((p) => {
      const lp = S.lastPrice(p.id);
      return `<li class="tap" data-prod="${p.id}"><div class="grow"><div class="name">${esc(p.name)}</div>
        <div class="meta">${p.mode === 'kg' ? 'por kg' : 'por unidade'}${p.barcodes?.length ? ' · código ligado' : ''}</div></div>
        <div class="price">${lp ? fmt(lp.unitPrice) : ''}</div></li>`;
    }).join('')}</ul></div>`).join('') || '<p class="empty">Nada encontrado.</p>'}
  <p class="sub" style="text-align:center;margin-top:18px">Backup dos dados: no fim da tela Início. Versão do app: ${APP_VERSION}.</p>`;
}

// ================= Eventos da tela =================
function bind(v) {
  $$('[data-go]', v).forEach((el) => el.addEventListener('click', () => go(el.dataset.go)));
  const nb = $('#near', v); if (nb) bindNear(nb);
  $$('[data-trip]', v).forEach((el) => el.addEventListener('click', () => openTripSheet(el.dataset.trip)));
  $$('[data-hist]', v).forEach((el) => el.addEventListener('click', () => openHistory(el.dataset.hist)));
  $$('[data-plan]', v).forEach((el) => el.addEventListener('click', () => openPlanSheet(el.dataset.plan)));
  $$('[data-day]', v).forEach((el) => el.addEventListener('click', () => { calSel = el.dataset.day; render(); }));
  $$('[data-cal]', v).forEach((el) => el.addEventListener('click', () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + Number(el.dataset.cal), 1); render(); }));
  $$('[data-cmp]', v).forEach((el) => el.addEventListener('click', () => openCompareSheet(el.dataset.cmp)));
  $$('[data-prod]', v).forEach((el) => el.addEventListener('click', () => openProductSheet(el.dataset.prod)));
  $$('[data-edit]', v).forEach((el) => el.addEventListener('click', () => {
    const t = S.currentTrip(); const it = t.items.find((x) => x.id === el.dataset.edit);
    openItemSheet({ item: it });
  }));
  $$('[data-inc]', v).forEach((el) => el.addEventListener('click', () => changeQty(el.dataset.inc, 1)));
  $$('[data-dec]', v).forEach((el) => el.addEventListener('click', () => changeQty(el.dataset.dec, -1)));
  const q = $('#cat-q', v);
  if (q) q.addEventListener('input', () => { catQuery = q.value; const pos = q.selectionStart; render(); const nq = $('#cat-q'); nq.focus(); nq.setSelectionRange(pos, pos); });
  const imp = $('#import', v);
  if (imp) imp.addEventListener('change', async () => {
    const f = imp.files[0]; if (!f) return;
    imp.value = '';
    try {
      const text = await f.text();
      const { summary: sm } = S.parseBackup(text);
      const quando = sm.exportedAt ? ' de ' + new Date(sm.exportedAt).toLocaleDateString('pt-BR') : '';
      const msg = `Restaurar o backup${quando}?\n\nEle tem ${sm.trips} compra(s), ${sm.products} produto(s) e ${sm.plans} ida(s) agendada(s).\n\nOs dados atuais deste celular (${S.trips().length} compra(s)) serão substituídos.`;
      if (!confirm(msg)) return;
      S.importJSON(text);
      go('inicio');
      toast('Backup restaurado.', [{ label: 'Desfazer', fn: () => { if (S.undoImport()) { render(); toast('Dados anteriores de volta.'); } } }]);
    } catch (e) { alert('Não foi possível restaurar: ' + e.message); }
  });
  $$('[data-act]', v).forEach((el) => el.addEventListener('click', () => action(el.dataset.act)));
}

async function exportBackup() {
  const name = `compra-clara-backup-${S.ymd(new Date())}.json`;
  const file = new File([S.exportJSON()], name, { type: 'application/json' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Backup Compra Clara' });
      toast('Backup pronto.'); render(); return;
    }
  } catch (e) { if (e.name === 'AbortError') { render(); return; } }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('Arquivo de backup salvo em Downloads.'); render();
}

function changeQty(itemId, d) {
  const t = S.currentTrip(); const it = t.items.find((x) => x.id === itemId);
  if (!it) return;
  if (it.qty + d <= 0) { if (confirm(`Tirar "${it.name}" do carrinho?`)) S.removeItem(t.id, it.id); }
  else S.updateItem(t.id, it.id, { qty: it.qty + d });
  render();
}

function action(a) {
  const t = S.currentTrip();
  if (a === 'start') {
    const store = $('#n-store').value;
    if (!store.trim()) { $('#n-store').focus(); return; }
    const loc = near.loc && Date.now() - near.at < 20 * 60000 ? near.loc : null;
    const nt = S.startTrip({ store, budget: num($('#n-budget').value), loc });
    const todayPlan = startingPlan || S.plans().find((p) => !p.doneTripId && p.date === S.ymd(new Date()))?.id;
    if (todayPlan) S.updatePlan(todayPlan, { doneTripId: nt.id });
    startingPlan = null;
    Cam.warmUpOCR()?.catch(() => {});
    render();
  }
  if (a === 'scan') openCamera('barcode');
  if (a === 'tag') openCamera('tag');
  if (a === 'manual') openItemSheet({});
  if (a === 'budget') {
    const v = prompt('Orçamento desta compra (R$):', t.budget ? numIn(t.budget) : '');
    if (v !== null) { t.budget = num(v); S.data().settings.defaultBudget = t.budget; S.save(); render(); }
  }
  if (a === 'finish') openFinishSheet(t);
  if (a === 'cancel-trip') { if (confirm('Descartar esta compra e todos os itens dela?')) { S.deleteTrip(t.id); render(); } }
  if (a === 'new-product') openProductSheet(null);
  if (a === 'new-plan') openPlanSheet(null, calSel);
  if (a === 'export') exportBackup();
}

// ================= Folhas =================
function openSheet(html, onBind) {
  const sh = $('#sheet'); sh.innerHTML = html; sh.hidden = false; $('#sheet-backdrop').hidden = false;
  onBind?.(sh);
}
function closeSheet() { $('#sheet').hidden = true; $('#sheet-backdrop').hidden = true; $('#sheet').innerHTML = ''; }
$('#sheet-backdrop').addEventListener('click', closeSheet);

/**
 * Folha para adicionar/editar item.
 * opts: { item (edição), product, name, unitPrice, mode, promo, barcode, qty, options (preços lidos na etiqueta) }
 */
function openItemSheet(opts) {
  const t = S.currentTrip(); if (!t) return;
  const editing = opts.item || null;
  const st = {
    productId: editing?.productId || opts.product?.id || null,
    name: editing?.name || opts.product?.name || opts.name || '',
    mode: editing?.mode || opts.mode || opts.product?.mode || 'un',
    unitPrice: editing?.unitPrice ?? opts.unitPrice ?? null,
    qty: editing?.qty || opts.qty || 1,
    weight: editing?.weight || '',
    promo: editing?.promo ?? opts.promo ?? null,
    category: opts.product?.category || 'Outros',
    barcode: opts.barcode || null,
  };
  if (st.unitPrice == null && st.productId) { const lp = S.lastPrice(st.productId); if (lp) { st.unitPrice = lp.unitPrice; st.promoFromLast = true; } }
  const pt = st.promo?.type || 'none';

  openSheet(`
    <h3>${editing ? 'Editar item' : 'Adicionar item'}</h3>
    <p class="sub">${esc(t.store)}${st.barcode ? ' · código ' + esc(st.barcode) : ''}</p>
    ${opts.options?.length > 1 ? `<label class="f">Preços na etiqueta</label>
    <div class="tag-prices" id="i-opts">${opts.options.map((o, i) => `<button data-o="${i}" class="${i ? '' : 'on'}"><small>${esc(o.label)}</small><b>${fmt(o.price)}</b></button>`).join('')}</div>` : ''}
    <label class="f">Produto</label>
    <input id="i-name" class="input" autocomplete="off" placeholder="Digite arroz, leite, banana…" value="${esc(st.name)}">
    <div id="i-sug" class="suggest" hidden></div>
    <div id="i-newcat" ${st.productId || !st.name ? 'hidden' : ''}>
      <label class="f">Categoria (produto novo)</label>
      <select id="i-cat" class="input">${CATEGORIES.map((c) => `<option ${c === st.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
    </div>
    <label class="f">Vendido por</label>
    <div class="toggle" id="i-mode"><button data-m="un" class="${st.mode === 'un' ? 'on' : ''}">Unidade</button><button data-m="kg" class="${st.mode === 'kg' ? 'on' : ''}">Quilo (kg)</button></div>
    <div class="f-row">
      <div><label class="f" id="i-price-l">${st.mode === 'kg' ? 'Preço do kg' : 'Preço da unidade'}</label><input id="i-price" class="input" inputmode="decimal" placeholder="0,00" value="${st.unitPrice != null ? numIn(st.unitPrice.toFixed(2)) : ''}"></div>
      <div id="i-qty-w" ${st.mode === 'kg' ? 'hidden' : ''}><label class="f">Quantidade</label><input id="i-qty" class="input" inputmode="numeric" value="${st.qty}"></div>
      <div id="i-w-w" ${st.mode === 'kg' ? '' : 'hidden'}><label class="f">Peso (kg)</label><input id="i-w" class="input" inputmode="decimal" placeholder="Ex.: 1,250" value="${numIn(st.weight)}"></div>
    </div>
    <div id="i-promo-w" ${st.mode === 'kg' ? 'hidden' : ''}>
      <label class="f">Promoção na etiqueta</label>
      <div class="toggle four" id="i-promo">
        <button data-p="none" class="${pt === 'none' ? 'on' : ''}">Nenhuma</button>
        <button data-p="leve" class="${pt === 'leve' ? 'on' : ''}">Leve N por R$</button>
        <button data-p="pague" class="${pt === 'pague' ? 'on' : ''}">Leve N pague M</button>
        <button data-p="apartir" class="${pt === 'apartir' ? 'on' : ''}">A partir de N, R$ cada</button>
      </div>
      <div class="f-row" id="i-promo-f" ${pt === 'none' ? 'hidden' : ''}>
        <div><label class="f" id="i-pn-l">Leve (un)</label><input id="i-pn" class="input" inputmode="numeric" value="${st.promo?.n || ''}"></div>
        <div><label class="f" id="i-pv-l">${pt === 'pague' ? 'Pague (un)' : pt === 'apartir' ? 'Preço de cada' : 'Por (R$ total)'}</label><input id="i-pv" class="input" inputmode="decimal" value="${st.promo ? numIn(st.promo.type === 'pague' ? st.promo.pay : st.promo.price?.toFixed(2)) : ''}"></div>
      </div>
    </div>
    <div class="calc"><span>Total do item</span><b id="i-total">R$ 0,00</b></div>
    <div id="i-hint" class="hint" style="margin-top:6px"></div>
    <div class="foot">
      ${editing ? '<button class="btn danger" id="i-del">Remover</button>' : '<button class="btn" id="i-cancel">Cancelar</button>'}
      <button class="btn primary" id="i-save">${editing ? 'Salvar' : 'Adicionar'}</button>
    </div>`, (sh) => {
    let promoType = pt;
    const read = () => {
      const mode = $('#i-mode .on', sh).dataset.m;
      let promo = null;
      if (mode === 'un' && promoType !== 'none') {
        const n = Math.floor(num($('#i-pn', sh).value)); const v = num($('#i-pv', sh).value);
        if (n >= 2 && v > 0) promo = promoType === 'pague' ? { type: 'pague', n, pay: Math.floor(v) } : { type: promoType, n, price: round2(v) };
      }
      return { mode, unitPrice: round2(num($('#i-price', sh).value)), qty: Math.max(1, Math.floor(num($('#i-qty', sh).value) || 1)), weight: num($('#i-w', sh).value), promo };
    };
    const recalc = () => {
      const r = read();
      $('#i-total', sh).textContent = fmt(itemTotal(r));
      $('#i-hint', sh).textContent = promoHint(r);
    };
    sh.addEventListener('input', recalc);
    $$('#i-mode button', sh).forEach((b) => b.addEventListener('click', () => {
      $$('#i-mode button', sh).forEach((x) => x.classList.toggle('on', x === b));
      const kg = b.dataset.m === 'kg';
      $('#i-qty-w', sh).hidden = kg; $('#i-w-w', sh).hidden = !kg; $('#i-promo-w', sh).hidden = kg;
      $('#i-price-l', sh).textContent = kg ? 'Preço do kg' : 'Preço da unidade';
      recalc();
    }));
    $$('#i-promo button', sh).forEach((b) => b.addEventListener('click', () => {
      promoType = b.dataset.p;
      $$('#i-promo button', sh).forEach((x) => x.classList.toggle('on', x === b));
      $('#i-promo-f', sh).hidden = promoType === 'none';
      $('#i-pv-l', sh).textContent = promoType === 'pague' ? 'Pague (un)' : promoType === 'apartir' ? 'Preço de cada' : 'Por (R$ total)';
      recalc();
    }));

    // Preços lidos na etiqueta: o normal já vem marcado; tocar em outro troca o preço
    $$('#i-opts button', sh).forEach((b) => b.addEventListener('click', () => {
      const o = opts.options[b.dataset.o];
      $$('#i-opts button', sh).forEach((x) => x.classList.toggle('on', x === b));
      $('#i-price', sh).value = numIn((o.member ? o.price : opts.unitPrice).toFixed(2));
      $('#i-promo [data-p="' + (o.member ? 'none' : pt) + '"]', sh).click();
      $('#i-qty', sh).value = o.qty || 1;
      recalc();
    }));

    // Busca de produto no catálogo
    const nameIn = $('#i-name', sh), sug = $('#i-sug', sh);
    nameIn.addEventListener('input', () => {
      st.productId = null;
      const q = normalize(nameIn.value.trim());
      $('#i-newcat', sh).hidden = !q;
      if (q.length < 2) { sug.hidden = true; return; }
      const found = S.products().filter((p) => normalize(p.name).includes(q)).slice(0, 8);
      sug.innerHTML = found.map((p) => { const lp = S.lastPrice(p.id); return `<button data-pid="${p.id}"><span>${esc(p.name)}</span><small>${lp ? fmt(lp.unitPrice) : esc(p.category)}</small></button>`; }).join('');
      sug.hidden = !found.length;
      $$('button', sug).forEach((b) => b.addEventListener('click', () => {
        const p = S.productById(b.dataset.pid);
        st.productId = p.id; nameIn.value = p.name; sug.hidden = true; $('#i-newcat', sh).hidden = true;
        $$('#i-mode button', sh).find((x) => x.dataset.m === p.mode)?.click();
        const lp = S.lastPrice(p.id);
        if (lp && !$('#i-price', sh).value) $('#i-price', sh).value = numIn(lp.unitPrice.toFixed(2));
        recalc();
        $('#i-price', sh).focus();
      }));
    });

    $('#i-cancel', sh)?.addEventListener('click', closeSheet);
    $('#i-del', sh)?.addEventListener('click', () => { S.removeItem(t.id, editing.id); closeSheet(); render(); });
    $('#i-save', sh).addEventListener('click', () => {
      const r = read();
      const name = nameIn.value.trim();
      if (!name) { nameIn.focus(); return; }
      if (!r.unitPrice) { $('#i-price', sh).focus(); return; }
      if (r.mode === 'kg' && !r.weight) { $('#i-w', sh).focus(); return; }
      let pid = st.productId;
      if (!pid) {
        const exact = S.products().find((p) => normalize(p.name) === normalize(name));
        pid = exact ? exact.id : S.addProduct({ name, category: $('#i-cat', sh).value, mode: r.mode }).id;
      }
      if (st.barcode) S.linkBarcode(pid, st.barcode);
      const p = S.productById(pid);
      if (p && p.mode !== r.mode) S.updateProduct(pid, { mode: r.mode });
      const data = { productId: pid, name: p?.name || name, ...r };
      if (editing) S.updateItem(t.id, editing.id, data); else S.addItem(t.id, data);
      closeSheet(); render();
      if (!editing) toast(`${data.name}: ${fmt(itemTotal(data))}`);
    });
    recalc();
    if (!st.name) setTimeout(() => nameIn.focus(), 250);
  });
}

function openFinishSheet(t) {
  const total = S.tripTotal(t);
  openSheet(`
    <h3>Finalizar compra</h3>
    <p class="sub">${esc(t.store)} · ${t.items.length} itens</p>
    <div class="calc"><span>Total previsto</span><b>${fmt(total)}</b></div>
    <label class="f" for="f-paid">Valor cobrado no caixa (opcional)</label>
    <input id="f-paid" class="input" inputmode="decimal" placeholder="${numIn(total.toFixed(2))}">
    <p class="sub" id="f-diff" style="margin-top:8px"></p>
    <div class="foot"><button class="btn" id="f-back">Voltar</button><button class="btn olive" id="f-ok">Concluir</button></div>
  `, (sh) => {
    const paid = $('#f-paid', sh);
    paid.addEventListener('input', () => {
      const v = num(paid.value); const d = round2(v - total);
      $('#f-diff', sh).innerHTML = !paid.value ? '' : Math.abs(d) < 0.01 ? '<b class="down">Bateu certinho com a previsão.</b>'
        : `<b class="${d > 0 ? 'up' : 'down'}">${d > 0 ? 'Caixa cobrou ' + fmt(d) + ' a mais' : 'Caixa cobrou ' + fmt(-d) + ' a menos'}</b> que o previsto. Vale conferir o cupom.`;
    });
    $('#f-back', sh).addEventListener('click', closeSheet);
    $('#f-ok', sh).addEventListener('click', () => {
      S.closeTrip(t.id, paid.value ? num(paid.value) : null);
      closeSheet(); go('inicio'); toast('Compra registrada.');
    });
  });
}

function openTripSheet(id) {
  const t = S.trips().find((x) => x.id === id); if (!t) return;
  const total = S.tripTotal(t);
  openSheet(`
    <h3>${esc(t.store)}</h3>
    <p class="sub">${new Date(t.startedAt).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })} · ${timeBR(t.startedAt)}</p>
    <div class="calc"><span>Previsto</span><b>${fmt(total)}</b></div>
    ${t.paid != null ? `<div class="calc" style="margin-top:8px;background:var(--amber-soft)"><span>Cobrado no caixa</span><b>${fmt(t.paid)}</b></div>` : ''}
    <ul class="list" style="margin-top:10px">${t.items.map((i) => `<li><div class="grow"><div class="name">${esc(i.name)}</div><div class="meta">${i.mode === 'kg' ? String(i.weight).replace('.', ',') + ' kg × ' + fmt(i.unitPrice) : i.qty + ' × ' + fmt(i.unitPrice)}${i.promo ? ' · ' + esc(promoLabel(i.promo)) : ''}</div></div><div class="price">${fmt(itemTotal(i))}</div></li>`).join('')}</ul>
    ${S.trips().length > 1 ? '<button class="btn block" id="t-cmp" style="margin-top:14px">Comparar com outra ida</button>' : ''}
    <div class="foot">
      <button class="btn danger" id="t-del">Apagar</button>
      ${t.closedAt ? '<button class="btn" id="t-reopen">Reabrir para editar</button>' : '<button class="btn primary" id="t-open">Continuar compra</button>'}
    </div>`, (sh) => {
    $('#t-del', sh).addEventListener('click', () => { if (confirm('Apagar esta ida ao mercado?')) { S.deleteTrip(t.id); closeSheet(); render(); } });
    $('#t-reopen', sh)?.addEventListener('click', () => {
      if (S.currentTrip()) { alert('Finalize a compra em andamento antes.'); return; }
      S.reopenTrip(t.id); closeSheet(); go('compra');
    });
    $('#t-open', sh)?.addEventListener('click', () => { closeSheet(); go('compra'); });
    $('#t-cmp', sh)?.addEventListener('click', () => openCompareSheet(t.id));
  });
}

function prevSameStore(t) {
  return S.tripsByDate().find((x) => x.id !== t.id && normalize(x.store) === normalize(t.store) && S.tripDate(x) < S.tripDate(t)) || null;
}

function openCompareSheet(idA, idB) {
  const all = S.tripsByDate();
  const a = all.find((t) => t.id === idA); if (!a) return;
  const others = all.filter((t) => t.id !== a.id);
  if (!others.length) { toast('Registre outra ida para poder comparar.'); return; }
  // Padrão: a ida anterior a esta; se não houver, a mais próxima
  const b = others.find((t) => t.id === idB) || prevSameStore(a) || others.find((t) => S.tripDate(t) < S.tripDate(a)) || others[0];
  const c = S.compareTrips(a, b);
  const label = (t) => `${t.store} · ${dateBR(t.startedAt)} · ${fmt(S.tripSpent(t))}`;
  const unit = (r) => (r.mode === 'kg' ? '/kg' : '');
  const rows = (list, cls) => list.map((r) => `<li><div class="grow"><div class="name">${esc(r.name)}</div><div class="meta">${fmt(r.b)}${unit(r)} → ${fmt(r.a)}${unit(r)}</div></div><div class="price ${cls}">${r.diff > 0 ? '+' : ''}${fmt(r.diff)} <small>(${r.pct > 0 ? '+' : ''}${(r.pct * 100).toFixed(0)}%)</small></div></li>`).join('');
  const only = (list) => list.map((r) => `<li><div class="grow"><div class="name">${esc(r.name)}</div><div class="meta">${r.mode === 'kg' ? String(round2(r.weight)).replace('.', ',') + ' kg' : r.qty + ' un'}</div></div><div class="price">${fmt(r.total)}</div></li>`).join('');
  openSheet(`
    <h3>Comparar idas</h3>
    <label class="f">Esta ida</label>
    <select id="c-a" class="input">${all.map((t) => `<option value="${t.id}" ${t.id === a.id ? 'selected' : ''}>${esc(label(t))}</option>`).join('')}</select>
    <label class="f">Comparar com</label>
    <select id="c-b" class="input">${others.map((t) => `<option value="${t.id}" ${t.id === b.id ? 'selected' : ''}>${esc(label(t))}</option>`).join('')}</select>
    <div class="grid2" style="margin-top:14px">
      <div class="card stat hl"><small>Esta ida</small><b>${fmt(c.ta)}</b><span>${c.itemsA} itens</span></div>
      <div class="card stat"><small>Outra ida</small><b>${fmt(c.tb)}</b><span>${c.itemsB} itens</span></div>
    </div>
    <div class="calc" style="margin-top:0"><span>Diferença</span><b class="${c.diff > 0 ? 'up' : 'down'}">${c.diff > 0 ? '+' : ''}${fmt(c.diff)}</b></div>
    <p class="sub" style="margin-top:8px">Preço de ${c.up.length + c.down.length + c.same.length} produto(s) comprados nas duas: ${c.up.length} subiram, ${c.down.length} baixaram, ${c.same.length} iguais.</p>
    ${c.up.length ? `<h2 style="margin-top:14px">Ficaram mais caros</h2><ul class="list">${rows(c.up, 'up')}</ul>` : ''}
    ${c.down.length ? `<h2 style="margin-top:14px">Ficaram mais baratos</h2><ul class="list">${rows(c.down, 'down')}</ul>` : ''}
    ${c.onlyA.length ? `<h2 style="margin-top:14px">Só nesta ida</h2><ul class="list">${only(c.onlyA)}</ul>` : ''}
    ${c.onlyB.length ? `<h2 style="margin-top:14px">Só na outra ida</h2><ul class="list">${only(c.onlyB)}</ul>` : ''}
    <div class="foot"><span></span><button class="btn" id="c-ok">Fechar</button></div>`, (sh) => {
    $('#c-ok', sh).addEventListener('click', closeSheet);
    $('#c-a', sh).addEventListener('change', (e) => openCompareSheet(e.target.value));
    $('#c-b', sh).addEventListener('change', (e) => openCompareSheet(a.id, e.target.value));
  });
}

function openHistory(pid) {
  const p = S.productById(pid); const h = S.priceHistory(pid).reverse();
  openSheet(`
    <h3>${esc(p.name)}</h3><p class="sub">Histórico de preços</p>
    <ul class="list">${h.map((r) => `<li><div class="grow"><div class="name">${esc(r.store)}</div><div class="meta">${r.date.toLocaleDateString('pt-BR')}${r.promo ? ' · ' + esc(promoLabel(r.promo)) : ''}</div></div><div class="price">${fmt(r.unitPrice)}${r.mode === 'kg' ? '/kg' : ''}</div></li>`).join('')}</ul>
    <div class="foot"><span></span><button class="btn" id="h-ok">Fechar</button></div>`,
  (sh) => $('#h-ok', sh).addEventListener('click', closeSheet));
}

function openProductSheet(pid) {
  const p = pid ? S.productById(pid) : null;
  openSheet(`
    <h3>${p ? 'Editar produto' : 'Novo produto'}</h3>
    <label class="f">Nome</label><input id="p-name" class="input" value="${esc(p?.name || '')}">
    <label class="f">Categoria</label><select id="p-cat" class="input">${CATEGORIES.map((c) => `<option ${c === (p?.category || 'Outros') ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
    <label class="f">Vendido por</label>
    <div class="toggle" id="p-mode"><button data-m="un" class="${(p?.mode || 'un') === 'un' ? 'on' : ''}">Unidade</button><button data-m="kg" class="${p?.mode === 'kg' ? 'on' : ''}">Quilo (kg)</button></div>
    <label class="f">Códigos de barras ligados</label>
    <p class="sub" style="margin:0">${p?.barcodes?.length ? p.barcodes.map(esc).join(', ') : 'Nenhum. Ao ler um código novo na compra, ele é ligado ao produto.'}</p>
    <div class="foot"><button class="btn" id="p-cancel">Cancelar</button><button class="btn primary" id="p-save">Salvar</button></div>`, (sh) => {
    $$('#p-mode button', sh).forEach((b) => b.addEventListener('click', () => $$('#p-mode button', sh).forEach((x) => x.classList.toggle('on', x === b))));
    $('#p-cancel', sh).addEventListener('click', closeSheet);
    $('#p-save', sh).addEventListener('click', () => {
      const name = $('#p-name', sh).value.trim(); if (!name) return;
      const patch = { name, category: $('#p-cat', sh).value, mode: $('#p-mode .on', sh).dataset.m };
      if (p) S.updateProduct(p.id, patch); else S.addProduct(patch);
      closeSheet(); render();
    });
  });
}


// ================= Agenda =================
const WEEK = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
let calMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let calSel = S.ymd(new Date());
let startingPlan = null;
const parseYMD = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
function planWhen(p) {
  const d = parseYMD(p.date);
  const today = S.ymd(new Date()), tomorrow = S.ymd(new Date(Date.now() + 864e5));
  const dia = p.date === today ? 'Hoje' : p.date === tomorrow ? 'Amanhã' : d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });
  return dia + (p.time ? ' às ' + p.time : '');
}

function viewAgenda() {
  const y = calMonth.getFullYear(), m = calMonth.getMonth();
  const first = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate();
  const today = S.ymd(new Date());
  const planDays = new Set(S.plans().map((p) => p.date));
  const tripDays = new Set(S.trips().map((t) => S.ymd(S.tripDate(t))));
  const cells = [];
  for (let i = 0; i < first.getDay(); i++) cells.push('<span></span>');
  for (let d = 1; d <= days; d++) {
    const k = S.ymd(new Date(y, m, d));
    cells.push(`<button class="day ${k === today ? 'today' : ''} ${k === calSel ? 'sel' : ''}" data-day="${k}">${d}
      <span class="dots">${planDays.has(k) ? '<i class="pl"></i>' : ''}${tripDays.has(k) ? '<i class="tr"></i>' : ''}</span></button>`);
  }
  const selPlans = S.plans().filter((p) => p.date === calSel).sort((a, b) => a.time.localeCompare(b.time));
  const selTrips = S.trips().filter((t) => S.ymd(S.tripDate(t)) === calSel);
  const upcoming = S.plans().filter((p) => !p.doneTripId && p.date >= today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 6);
  return `
  <h1>Agenda</h1>
  <p class="sub">Planeje as idas ao mercado. Toque num dia para agendar.</p>
  <div class="card">
    <div class="row between"><button class="btn" data-cal="-1" aria-label="Mês anterior">‹</button>
      <h2>${((m) => m[0].toUpperCase() + m.slice(1))(calMonth.toLocaleDateString('pt-BR', { month: 'long' }))} ${y}</h2>
      <button class="btn" data-cal="1" aria-label="Próximo mês">›</button></div>
    <div class="cal">${WEEK.map((w) => `<b>${w}</b>`).join('')}${cells.join('')}</div>
    <p class="sub" style="margin:10px 0 0"><i class="lg pl"></i> agendada &nbsp; <i class="lg tr"></i> compra feita</p>
  </div>
  <div class="card">
    <div class="row between"><h2>${esc(cap(parseYMD(calSel).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })))}</h2></div>
    ${selPlans.length || selTrips.length ? `<ul class="list">
      ${selPlans.map((p) => `<li class="tap" data-plan="${p.id}"><div class="grow"><div class="name">${esc(p.store)} ${p.doneTripId ? '<span class="badge">feita</span>' : ''}</div><div class="meta">${p.time || 'sem horário'}${p.note ? ' · ' + esc(p.note) : ''}</div></div><div class="price">${p.budget ? fmt(p.budget) : ''}</div></li>`).join('')}
      ${selTrips.map((t) => `<li class="tap" data-trip="${t.id}"><div class="grow"><div class="name">${esc(t.store)} <span class="badge warn">compra</span></div><div class="meta">${timeBR(t.startedAt)} · ${t.items.length} itens</div></div><div class="price">${fmt(S.tripSpent(t))}</div></li>`).join('')}
    </ul>` : '<p class="empty">Nada neste dia.</p>'}
    <button class="btn primary block" data-act="new-plan" style="margin-top:8px">+ Agendar ida neste dia</button>
  </div>
  <div class="card">
    <h2>Próximas idas</h2>
    ${upcoming.length ? `<ul class="list">${upcoming.map((p) => `<li class="tap" data-plan="${p.id}"><div class="grow"><div class="name">${esc(p.store)}</div><div class="meta">${esc(planWhen(p))}</div></div><div class="price">${p.budget ? fmt(p.budget) : ''}</div></li>`).join('')}</ul>` : '<p class="empty">Nenhuma ida agendada.</p>'}
  </div>`;
}

function icsFor(p) {
  const d = p.date.replace(/-/g, '');
  const t = (p.time || '09:00').replace(':', '') + '00';
  const pad = (n) => String(n).padStart(2, '0');
  const [hh, mm] = (p.time || '09:00').split(':').map(Number);
  const end = `${pad((hh + 1) % 24)}${pad(mm)}00`;
  const escI = (s) => String(s).replace(/[\\,;]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Compra Clara//PT', 'BEGIN:VEVENT', `UID:${p.id}@compra-clara`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`, `DTSTART:${d}T${t}`, `DTEND:${d}T${end}`,
    `SUMMARY:${escI('Mercado: ' + p.store)}`, `DESCRIPTION:${escI((p.budget ? 'Orçamento ' + fmt(p.budget) + '. ' : '') + (p.note || ''))}`,
    'BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', 'DESCRIPTION:Ida ao mercado', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}

function openPlanSheet(id, date) {
  const p = id ? S.plans().find((x) => x.id === id) : null;
  const st = S.data().settings;
  const stores = [...new Set([...S.trips().map((x) => x.store), ...S.plans().map((x) => x.store)])];
  openSheet(`
    <h3>${p ? 'Ida agendada' : 'Agendar ida ao mercado'}</h3>
    <div class="f-row">
      <div><label class="f">Dia</label><input id="pl-date" type="date" class="input" value="${esc(p?.date || date || S.ymd(new Date()))}"></div>
      <div><label class="f">Horário</label><input id="pl-time" type="time" class="input" value="${esc(p?.time || '')}"></div>
    </div>
    <label class="f">Supermercado</label>
    <input id="pl-store" class="input" list="pl-stores" value="${esc(p?.store || st.lastStore || '')}" placeholder="Ex.: Mar Vermelho">
    <datalist id="pl-stores">${stores.map((s) => `<option value="${esc(s)}">`).join('')}</datalist>
    <label class="f">Orçamento (opcional)</label>
    <input id="pl-budget" class="input" inputmode="decimal" placeholder="R$ 0,00" value="${p?.budget ? numIn(p.budget) : (st.defaultBudget ? numIn(st.defaultBudget) : '')}">
    <label class="f">Anotação (opcional)</label>
    <input id="pl-note" class="input" placeholder="Ex.: compra do mês, churrasco…" value="${esc(p?.note || '')}">
    ${p ? `<button class="btn block" id="pl-ics" style="margin-top:14px">Lembrete no calendário do celular</button>
      ${!p.doneTripId && !S.currentTrip() ? '<button class="btn olive block" id="pl-start" style="margin-top:10px">Começar esta compra agora</button>' : ''}` : ''}
    <div class="foot">${p ? '<button class="btn danger" id="pl-del">Apagar</button>' : '<button class="btn" id="pl-cancel">Cancelar</button>'}
      <button class="btn primary" id="pl-save">Salvar</button></div>`, (sh) => {
    const read = () => ({ date: $('#pl-date', sh).value, time: $('#pl-time', sh).value, store: $('#pl-store', sh).value, budget: num($('#pl-budget', sh).value), note: $('#pl-note', sh).value });
    $('#pl-cancel', sh)?.addEventListener('click', closeSheet);
    $('#pl-del', sh)?.addEventListener('click', () => { if (confirm('Apagar esta ida agendada?')) { S.deletePlan(p.id); closeSheet(); render(); } });
    $('#pl-save', sh).addEventListener('click', () => {
      const r = read(); if (!r.date) { $('#pl-date', sh).focus(); return; }
      if (p) S.updatePlan(p.id, { ...r, store: r.store.trim() || 'Mercado' }); else S.addPlan(r);
      calSel = r.date; const d = parseYMD(r.date); calMonth = new Date(d.getFullYear(), d.getMonth(), 1);
      closeSheet(); render(); toast(p ? 'Ida atualizada.' : 'Ida agendada.');
    });
    $('#pl-ics', sh)?.addEventListener('click', () => {
      const blob = new Blob([icsFor({ ...p, ...read() })], { type: 'text/calendar' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `mercado-${p.date}.ics`; a.click();
    });
    $('#pl-start', sh)?.addEventListener('click', () => {
      const r = read();
      S.data().settings.lastStore = r.store; S.data().settings.defaultBudget = r.budget; S.save();
      startingPlan = p.id; closeSheet(); go('compra');
    });
  });
}

// ================= Aparência e ajustes =================
const THEME_KEY = 'compraclara.theme';
function currentTheme() { try { return localStorage.getItem(THEME_KEY) || 'auto'; } catch { return 'auto'; } }
function applyTheme(t) {
  try { localStorage.setItem(THEME_KEY, t); } catch { /* */ }
  if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t);
}
$('#settings-btn').addEventListener('click', () => {
  const t = currentTheme();
  openSheet(`
    <h3>Ajustes</h3>
    <label class="f">Aparência</label>
    <div class="toggle theme-seg" id="th">${[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']].map(([k, l]) => `<button data-th="${k}" class="${t === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <p class="sub" style="margin-top:8px">Automático segue o modo claro ou escuro do celular.</p>
    <button class="btn block" id="st-welcome" style="margin-top:10px">Ver a apresentação de novo</button>
    <a class="btn block" href="privacidade.html" style="margin-top:10px;text-decoration:none">Política de privacidade</a>
    <p class="sub" style="margin-top:14px;text-align:center">Compra Clara · versão ${APP_VERSION}</p>
    <div class="foot"><span></span><button class="btn primary" id="st-ok">Fechar</button></div>`, (sh) => {
    $$('#th button', sh).forEach((b) => b.addEventListener('click', () => { applyTheme(b.dataset.th); $$('#th button', sh).forEach((x) => x.classList.toggle('on', x === b)); }));
    $('#st-ok', sh).addEventListener('click', closeSheet);
    $('#st-welcome', sh).addEventListener('click', () => { closeSheet(); showWelcome(); });
  });
});

// ================= Época de Natal (1º/dez a 6/jan) =================
function isChristmas(d = new Date()) { const m = d.getMonth(), day = d.getDate(); return (m === 11) || (m === 0 && day <= 6); }
if (isChristmas()) {
  $$('img[src="icons/icon.svg"]').forEach((img) => { img.src = 'icons/icon-natal.svg'; });
  document.documentElement.classList.add('natal');
}

// ================= Boas-vindas =================
function showWelcome() {
  const w = $('#welcome'), sl = $('#w-slides'), dots = $$('#w-dots i'), next = $('#w-next');
  w.hidden = false; sl.scrollLeft = 0;
  const idx = () => Math.round(sl.scrollLeft / sl.clientWidth);
  const update = () => { const i = idx(); dots.forEach((d, k) => d.classList.toggle('on', k === i)); next.textContent = i === dots.length - 1 ? 'Começar' : 'Continuar'; };
  sl.onscroll = update; update();
  const done = () => { w.hidden = true; S.data().settings.welcomed = true; S.save(); };
  next.onclick = () => { const i = idx(); if (i >= dots.length - 1) done(); else sl.scrollTo({ left: (i + 1) * sl.clientWidth, behavior: 'smooth' }); };
  $('#w-skip').onclick = done;
}

// ================= Toast =================
let toastTimer;
function toast(msg, actions = []) {
  const el = $('#toast');
  el.innerHTML = `<span class="grow">${esc(msg)}</span>${actions.map((a, i) => `<button data-i="${i}">${esc(a.label)}</button>`).join('')}`;
  el.hidden = false;
  $$('button', el).forEach((b) => b.addEventListener('click', () => { el.hidden = true; actions[b.dataset.i].fn(); }));
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.hidden = true), actions.length ? 6000 : 2600);
}

// ================= Câmera =================
let camMode = 'barcode';
let stopScan = null;
let pendingBarcode = null;
let pendingProduct = null;

async function openCamera(mode) {
  const cam = $('#camera');
  cam.hidden = false;
  pendingBarcode = null;
  pendingProduct = null;
  try {
    await Cam.openCamera($('#cam-video'));
  } catch (e) {
    cam.hidden = true;
    alert('Não foi possível abrir a câmera. Verifique se o app tem permissão para usar a câmera.\n\n' + e.message);
    return;
  }
  setCamMode(mode);
}

function setCamMode(mode) {
  camMode = mode;
  const cam = $('#camera');
  cam.classList.toggle('tag', mode === 'tag');
  $$('[data-cam]').forEach((b) => b.classList.toggle('on', b.dataset.cam === mode));
  $('#cam-shutter').hidden = mode !== 'tag';
  stopScan?.(); stopScan = null;
  if (mode === 'barcode') {
    hint('Aponte para o código de barras do produto');
    stopScan = Cam.scanBarcodes($('#cam-video'), onBarcode);
  } else {
    hint(pendingBarcode ? 'Produto novo. Enquadre a etiqueta de preço e toque no botão' : 'Enquadre a etiqueta de preço e toque no botão');
    Cam.warmUpOCR()?.catch(() => hint('Leitura de etiqueta indisponível. Use "Digitar".'));
  }
}
function hint(t) { $('#cam-hint').textContent = t; }

function closeCam() {
  stopScan?.(); stopScan = null;
  Cam.closeCamera();
  $('#camera').hidden = true;
}

$('#cam-close').addEventListener('click', closeCam);
$$('[data-cam]').forEach((b) => b.addEventListener('click', () => setCamMode(b.dataset.cam)));
$('#cam-torch').addEventListener('click', async (e) => {
  e.currentTarget.dataset.on = e.currentTarget.dataset.on === '1' ? '0' : '1';
  const ok = await Cam.setTorch(e.currentTarget.dataset.on === '1');
  if (!ok) hint('Este aparelho não permite ligar a lanterna por aqui');
});

function beep() {
  try { navigator.vibrate?.(60); } catch { /* */ }
}

function onBarcode(code) {
  beep();
  const t = S.currentTrip();
  const p = S.productByBarcode(code);
  if (p) {
    const lp = S.lastPrice(p.id);
    if (lp && lp.mode === 'un') {
      // Produto conhecido com preço: entra direto no carrinho
      const item = { productId: p.id, name: p.name, mode: 'un', unitPrice: lp.unitPrice, qty: 1, promo: lp.promo || null };
      S.addItem(t.id, item);
      closeCam(); render();
      toast(`${p.name} · ${fmt(lp.unitPrice)}`, [
        { label: 'Editar', fn: () => { const it = S.currentTrip().items.find((x) => x.productId === p.id); if (it) openItemSheet({ item: it }); } },
      ]);
      return;
    }
    // Conhecido mas sem preço (ou por kg): fotografar a etiqueta
    pendingBarcode = code;
    pendingProduct = p;
    setCamMode('tag');
    hint(`${p.name}. Agora fotografe a etiqueta de preço`);
    return;
  }
  // Código novo: lê a etiqueta para descobrir nome e preço
  pendingBarcode = code;
  pendingProduct = null;
  setCamMode('tag');
}

$('#cam-shutter').addEventListener('click', async () => {
  const btn = $('#cam-shutter');
  btn.disabled = true;
  hint('Lendo a etiqueta…');
  try {
    const video = $('#cam-video');
    const label = await Cam.readLabel(video, (lines) => !!parseTag(lines).unitPrice);
    let r = parseTag(label || [], S.products());
    // Não achou a etiqueta na imagem: lê a área da moldura
    if (!r.unitPrice) r = parseTag(await Cam.readTag(Cam.captureFrame(video, $('#cam-frame'))), S.products());
    if (!r.unitPrice) {
      // Etiqueta fora da moldura? Tenta a imagem inteira
      hint('Lendo a imagem inteira…');
      const r2 = parseTag(await Cam.readTag(Cam.captureFrame(video, null)), S.products());
      if (r2.unitPrice) r = r2;
    }
    const barcode = pendingBarcode || r.barcode;
    const product = pendingProduct || (r.barcode && S.productByBarcode(r.barcode)) || r.product;
    closeCam();
    if (r.unitPrice && product && r.options.length < 2) {
      // Leitura completa: adiciona direto e oferece editar
      const t = S.currentTrip();
      const item = { productId: product.id, name: product.name, mode: r.mode === 'kg' ? 'kg' : product.mode, unitPrice: r.unitPrice, qty: 1, promo: r.promo, weight: '' };
      if (item.mode === 'kg') { openItemSheet({ product, unitPrice: r.unitPrice, mode: 'kg', barcode }); return; }
      if (barcode) S.linkBarcode(product.id, barcode);
      S.addItem(t.id, item);
      render();
      toast(`${product.name} · ${fmt(r.unitPrice)}${r.promo ? ' · ' + promoLabel(r.promo) : ''}`, [
        { label: 'Editar', fn: () => { const it = S.currentTrip().items.find((x) => x.productId === product.id); if (it) openItemSheet({ item: it }); } },
      ]);
    } else {
      // Faltou algo ou há mais de um preço: abre o formulário já preenchido com o que foi lido
      openItemSheet({ product, name: product ? undefined : r.name, unitPrice: r.unitPrice, mode: r.mode, promo: r.promo, barcode, options: r.options });
      if (!r.unitPrice) toast('Não consegui ler o preço. Confira e digite.');
    }
  } catch (e) {
    console.error(e);
    hint('Não consegui ler. Tente aproximar e evitar reflexo.');
  } finally {
    btn.disabled = false;
  }
});

// ================= Início =================
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => reg.update()).catch(() => {});
  // Quando uma versão nova assume, recarrega uma vez para usá-la
  let reloaded = false;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
}
if (S.currentTrip()) tab = 'compra';
go(tab);
if (!S.data().settings.welcomed) showWelcome();

// ================= Início: cupom do mês =================
function monthForecast(cur) {
  const now = new Date(); const today = S.ymd(now);
  const ym = today.slice(0, 7);
  const planned = S.plans().filter((p) => !p.doneTripId && p.date >= today && p.date.startsWith(ym));
  const plannedSum = round2(planned.reduce((s, p) => s + (Number(p.budget) || 0), 0));
  return { spent: cur.total, planned: plannedSum, nPlanned: planned.length, total: round2(cur.total + plannedSum) };
}

function homeHero(months) {
  const cur = months[5], prev = months[4];
  const f = monthForecast(cur);
  const hist = months.slice(0, 5).filter((m) => m.total > 0);
  const avg = hist.length ? round2(hist.reduce((s, m) => s + m.total, 0) / hist.length) : 0;
  const mes = MONTHS_LONG[cur.date.getMonth()], mesAnt = MONTHS_LONG[prev.date.getMonth()];
  const d = round2(f.total - prev.total);
  const cmp = prev.total ? `<span class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${fmt(Math.abs(d))} ${d > 0 ? 'a mais' : 'a menos'} que ${mesAnt}</span>` : `<span>Sem compras em ${mesAnt}</span>`;
  const row = (a, b, cls = '') => `<div class="rc-row ${cls}"><span>${a}</span><i></i><b>${b}</b></div>`;
  return `
  <section class="hero-receipt">
    <p class="rc-head">Compra Clara · ${mes} de ${cur.date.getFullYear()}</p>
    ${row('Já gasto', fmt(f.spent))}
    ${f.nPlanned ? row(pl(f.nPlanned, 'Ida agendada', 'Idas agendadas'), fmt(f.planned)) : ''}
    <div class="rc-total"><span>${f.nPlanned ? 'Previsto no mês' : 'Total do mês'}</span><b>${fmtTag(f.total)}</b></div>
    ${row(cap(mesAnt), fmt(prev.total), 'muted')}
    ${avg ? row('Média dos últimos meses', fmt(avg), 'muted') : ''}
    <p class="rc-foot">${cmp}</p>
  </section>`;
}

function homeChart(months) {
  const cur = months[5]; const f = monthForecast(cur);
  const hist = months.slice(0, 5).filter((m) => m.total > 0);
  const avg = hist.length ? hist.reduce((s, m) => s + m.total, 0) / hist.length : 0;
  const max = Math.max(1, f.total, ...months.map((m) => m.total)) * 1.08;
  return `
  <div class="card">
    <h2>Mês a mês</h2>
    <ul class="hbars">${months.slice().reverse().map((m, i) => { const t = i === 0 ? f.total : m.total;
      return `<li class="${i === 0 ? 'cur' : ''}"><span>${MONTHS[m.date.getMonth()]}</span><div><i style="width:${(m.total / max) * 100}%"></i>${i === 0 && f.planned ? `<i class="plan" style="width:${(f.planned / max) * 100}%"></i>` : ''}</div><b>${t ? fmt(t) : '—'}</b></li>`; }).join('')}</ul>
    <p class="sub" style="margin:10px 0 0">${f.planned ? 'A parte listrada é o orçamento das idas agendadas. ' : ''}${avg ? `Média dos meses anteriores: <b>${fmt(avg)}</b>` : ''}</p>
  </div>`;
}
