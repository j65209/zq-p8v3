/* 브라이트비드 오피스 · 공동구매 모듈 (공동구매 현황 · 샘플 · 정산 · 통계)
 * 약속: office/MODULES.md — OFFICE.register 로 메뉴 4개를 붙인다. 틀 파일(index.html · office.js)은 건드리지 않는다.
 * 표: supabase/office-settle.sql (gb_campaigns · gb_orders · gb_samples · gb_settlements). 표가 없으면 예시 데이터로 보여 준다.
 * 계산: p/settle/calc.js (GBCalc) — 반올림 규칙은 그 파일 맨 위 주석과 화면 도움말에 같은 말로 적혀 있다.
 * 다른 데이터(예: 오피스 벤더팀)를 붙일 때: 표마다 source · extra 칸이 있고, 아래 TABLES 에 이름만 모여 있다. */
(function () {
  'use strict';
  var O = window.OFFICE;
  if (!O || !O.register) return;

  var TABLES = { campaigns: 'gb_campaigns', orders: 'gb_orders', samples: 'gb_samples', settlements: 'gb_settlements', sellers: 'cat_sellers_master' };
  var XLSX_URL = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
  var CALC_URL = new URL('../p/settle/calc.js?v=20261210', document.currentScript ? document.currentScript.src : location.href).href;
  var PUBLIC_URL = new URL('../p/settle/', document.currentScript ? document.currentScript.src : location.href).href;

  /* ---------------- 작은 도구 ---------------- */
  var esc = O.esc || function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function won(n) { return n === null || n === undefined || n === '' ? '-' : Math.trunc(Number(n) || 0).toLocaleString('ko-KR') + '원'; }
  function num(n) { return (Math.trunc(Number(n) || 0)).toLocaleString('ko-KR'); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return ymd(new Date()); }
  function addDays(s, n) { var d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d); }
  function dayDiff(a, b) { return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5); }
  function sdate(s) { return s ? String(s).slice(0, 10).replace(/-/g, '.') : '-'; }
  function short(s) { return s ? String(s).slice(5, 10).replace('-', '.') : ''; }
  // 아이콘은 이 모듈 안에 둔다 (틀의 아이콘 이름과 안 겹치게)
  var ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', chev: '<path d="M15 18l-6-6 6-6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    upload: '<path d="M12 16V5M7 10l5-5 5 5M5 20h14"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/>', copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h9"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    alert: '<path d="M12 3l10 18H2L12 3z"/><path d="M12 10v4M12 17h.01"/>', chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4V7z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
    won: '<path d="M4 6l3 12 5-10 5 10 3-12M3 11h18M3 14h18"/>', gift: '<rect x="3" y="8" width="18" height="13" rx="1"/><path d="M12 8v13M3 12h18M12 8c-2-4-6-4-6-1s6 1 6 1 6 2 6-1-4-3-6 1"/>'
  };
  function ico(n) { return ICONS[n] ? '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[n] + '</svg>' : ''; }
  function h(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  function toast(m, bad) { if (O.toast) O.toast(m, bad); }
  function uid() { return (crypto.randomUUID ? crypto.randomUUID() : 'x' + Date.now() + Math.random().toString(16).slice(2)); }
  function token() { var a = new Uint8Array(24); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (b) { return pad16(b); }).join(''); }
  function pad16(b) { return (b < 16 ? '0' : '') + b.toString(16); }
  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function val(root, name) { var el = root.querySelector('[name="' + name + '"]'); return el ? el.value.trim() : ''; }
  function nval(root, name) { var v = val(root, name); return v === '' ? null : Number(v); }
  function loadScript(src) {
    return new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { no(new Error('불러오기 실패: ' + src)); };
      document.head.appendChild(s);
    });
  }
  var calcReady = window.GBCalc ? Promise.resolve() : loadScript(CALC_URL);
  var xlsxP = null;
  function xlsx() { if (window.XLSX) return Promise.resolve(window.XLSX); xlsxP = xlsxP || loadScript(XLSX_URL).then(function () { return window.XLSX; }); return xlsxP; }
  function C() { return window.GBCalc; }

  var CH = { own: '자사몰', seller: '셀러몰' };
  var ST = { scheduled: '대기', active: '진행 중', ended: '종료' };
  var ST_B = { scheduled: 'warn', active: 'ok', ended: '' };
  var SHIP = { ready: '배송 준비', shipped: '배송 중', delivered: '배송 완료', canceled: '취소' };
  var S_SHIP = { ready: '준비', sent: '발송', arrived: '도착' };
  var S_SHIP_B = { ready: '', sent: 'warn', arrived: 'ok' };
  var DEC = { review: '검토 중', go: '진행', no: '안 함' };
  var DEC_B = { review: 'warn', go: 'ok', no: 'bad' };
  var SET_ST = { draft: '작성 중', confirmed: '확정', sent: '보냄', paid: '지급 완료' };
  var SET_ST_B = { draft: '', confirmed: 'pri', sent: 'warn', paid: 'ok' };
  var PARTY = { seller: '셀러', supplier: '공급사' };
  var BEARER = { company: '브라이트비드', seller: '셀러', supplier: '공급사' };
  var TAX = { none: '발행 안 함', todo: '발행 예정', issued: '발행 완료' };

  /* ---------------- 데이터 ---------------- */
  var D = { loaded: false, demo: false, campaigns: [], orders: [], samples: [], settlements: [], sellers: [], products: [], at: null, loading: null };

  function missing(err) { return !!err && (O.isMissingTable ? O.isMissingTable(err) : /42P01|PGRST205|does not exist/.test((err.code || '') + ' ' + (err.message || ''))); }
  // Supabase 는 한 번에 1000줄까지만 주므로 1000줄씩 이어 읽는다 (블로그페이 주문은 하루 수백 줄씩 쌓임)
  async function sel(table, q, orderCol) {
    if (!O.sb) return { data: null, error: { code: '42P01', message: 'no client' } };
    var out = [], step = 1000;
    for (var i = 0; i < 100; i++) {
      var r = await O.sb.from(table).select(q || '*').order(orderCol || 'id').range(i * step, i * step + step - 1);
      if (r.error) return r;
      var rows = r.data || [];
      out = out.concat(rows);
      if (rows.length < step) break;
    }
    return { data: out, error: null };
  }
  // 블로그페이에서 2분마다 저절로 들어오는 공동구매 · 주문 (이름 · 기간 · 옵션 · 주문은 손으로 안 고침)
  function isAuto(x) { return !!x && x.source === 'blogpay'; }
  function autoTag(x) { return isAuto(x) ? ' <span class="badge pri m-gb-auto" title="블로그페이에서 2분마다 저절로 맞춰져요">블로그페이</span>' : ''; }
  // 셀러 명단(cat_sellers_master)은 수집한 인플루언서까지 많아서 거래하는 셀러(tier=seller)만 이름 · 인스타로 읽는다
  function sellersQ() {
    if (!O.sb) return Promise.resolve({ data: [] });
    return O.sb.from(TABLES.sellers).select('id,name,ig,tier').eq('tier', 'seller').is('deleted_at', null).limit(5000);
  }
  function loadRaw(force) {
    if (D.loaded && !force) return Promise.resolve(D);
    if (D.loading && !force) return D.loading;
    D.loading = (async function () {
      var r = await Promise.all([sel(TABLES.campaigns), sel(TABLES.orders), sel(TABLES.samples), sel(TABLES.settlements), sellersQ(),
        sel('cat_products', 'id,name,price,option_rows,visible'), sel('cat_product_prices', 'product_id,supply_price', 'product_id')]);
      var gbMissing = r.slice(0, 4).some(function (x) { return missing(x.error); });
      if (gbMissing) { demoFill(); D.demo = true; }
      else {
        D.demo = false;
        var bad = r.slice(0, 4).filter(function (x) { return x.error; })[0];
        if (bad) toast('공동구매 데이터를 못 불러왔어요: ' + (bad.error.message || ''), true);
        D.campaigns = (r[0].data || []).filter(function (c) { return !c.deleted_at; });
        D.orders = r[1].data || [];
        D.samples = (r[2].data || []).filter(function (c) { return !c.deleted_at; });
        D.settlements = (r[3].data || []).filter(function (c) { return !c.deleted_at; });
      }
      D.sellers = (r[4].data || []).map(function (s) {
        return { id: s.id, name: s.name || s.ig || '(이름 없음)', handle: s.ig || '' };
      });
      var cost = {};
      (r[6].data || []).forEach(function (p) { cost[p.product_id] = p.supply_price; });
      D.products = (r[5].data || []).filter(function (p) { return p.name; }).map(function (p) {
        return { id: p.id, name: p.name, price: p.price, cost: cost[p.id], options: Array.isArray(p.option_rows) ? p.option_rows : [] };
      });
      if (D.demo && !D.products.length) D.products = DEMO_PRODUCTS;
      D.loaded = true; D.at = new Date(); D.loading = null;
      return D;
    })();
    return D.loading;
  }

  // 저장: 예시 모드면 화면 안에서만 바뀐다
  async function save(kind, row) {
    var list = D[kind];
    if (D.demo) {
      if (!row.id) row.id = kind === 'orders' ? Date.now() + Math.floor(Math.random() * 1000) : uid();
      var i = list.findIndex(function (x) { return x.id === row.id; });
      row.updated_at = new Date().toISOString();
      if (i >= 0) list[i] = Object.assign({}, list[i], row); else { row.created_at = row.updated_at; list.unshift(row); }
      toast('예시 모드라 화면에서만 바뀌어요 (데이터 표 준비 중)');
      return i >= 0 ? list[i] : row;
    }
    var body = Object.assign({}, row);
    delete body.created_at; delete body.updated_at;
    var r = await O.sb.from(TABLES[kind]).upsert(body).select().single();
    if (r.error) { toast('저장 못 했어요: ' + r.error.message, true); throw r.error; }
    var j = list.findIndex(function (x) { return x.id === r.data.id; });
    if (j >= 0) list[j] = r.data; else list.unshift(r.data);
    return r.data;
  }
  async function saveMany(kind, rows) {
    if (!rows.length) return [];
    if (D.demo) { rows.forEach(function (r) { r.id = r.id || Date.now() + Math.floor(Math.random() * 1e6); D[kind].push(r); }); toast('예시 모드라 화면에서만 바뀌어요 (데이터 표 준비 중)'); return rows; }
    var out = [];
    for (var i = 0; i < rows.length; i += 500) {
      var r = await O.sb.from(TABLES[kind]).upsert(rows.slice(i, i + 500), { onConflict: 'campaign_id,order_no,option_name' }).select();
      if (r.error) { toast('저장 못 했어요: ' + r.error.message, true); throw r.error; }
      out = out.concat(r.data);
    }
    var ids = {}; out.forEach(function (x) { ids[x.id] = 1; });
    D[kind] = D[kind].filter(function (x) { return !ids[x.id]; }).concat(out);
    return out;
  }
  async function remove(kind, id, soft) {
    if (D.demo) { D[kind] = D[kind].filter(function (x) { return x.id !== id; }); toast('예시 모드라 화면에서만 지워져요'); return; }
    var r = soft ? await O.sb.from(TABLES[kind]).update({ deleted_at: new Date().toISOString() }).eq('id', id)
      : await O.sb.from(TABLES[kind]).delete().eq('id', id);
    if (r.error) { toast('지우지 못했어요: ' + r.error.message, true); throw r.error; }
    D[kind] = D[kind].filter(function (x) { return x.id !== id; });
  }

  /* ---------------- 공동구매 계산 ---------------- */
  function cStatus(c) {
    if (c.status) return c.status;
    var t = today();
    if (!c.start_date || t < c.start_date) return 'scheduled';
    if (c.end_date && t > c.end_date) return 'ended';
    return 'active';
  }
  function ordersOf(cid) { return D.orders.filter(function (o) { return o.campaign_id === cid; }); }
  function itemPrice(c, opt) { var it = (c.items || []).find(function (i) { return norm(i.option_name) === norm(opt); }); return it ? Number(it.gb_price) || 0 : 0; }
  function orderAmount(c, o) { return o.amount === null || o.amount === undefined || o.amount === '' ? (Number(o.qty) || 0) * itemPrice(c, o.option_name) : Number(o.amount) || 0; }
  var aggCache = null;
  function agg(c) {
    if (!aggCache) aggCache = {};
    if (aggCache[c.id]) return aggCache[c.id];
    var a = { orders: 0, qty: 0, sales: 0, est: false, ship: { ready: 0, shipped: 0, delivered: 0, canceled: 0 } };
    var nos = {};
    ordersOf(c.id).forEach(function (o) {
      a.ship[o.ship_status || 'ready'] = (a.ship[o.ship_status || 'ready'] || 0) + 1;
      if (o.ship_status === 'canceled') return;
      nos[o.order_no || ('#' + o.id)] = 1;
      a.qty += Number(o.qty) || 0;
      if (o.amount === null || o.amount === undefined || o.amount === '') a.est = true;
      a.sales += orderAmount(c, o);
    });
    a.orders = Object.keys(nos).length;
    aggCache[c.id] = a;
    return a;
  }
  function dirty() { aggCache = null; }
  function cfgOf(c) {
    return {
      channel: c.channel || 'own', items: (c.items || []).map(function (i) { return Object.assign({}, i); }),
      seller_rate_mode: c.seller_rate_mode || 'same', seller_rate: c.seller_rate,
      supplier_mode: c.supplier_mode || 'rate', supplier_rate_mode: c.supplier_rate_mode || 'same', supplier_rate: c.supplier_rate,
      pay_fee_rate: c.pay_fee_rate, pay_fee_bearer: c.pay_fee_bearer || 'company'
    };
  }
  function campaignById(id) { return D.campaigns.find(function (c) { return c.id === id; }); }

  /* ---------------- 공통 화면 조각 ---------------- */
  function demoBanner(extra) {
    if (!D.demo) return;
    var msg = '공동구매 · 정산 숫자는 모두 예시예요 (office-settle.sql 실행 뒤 실제 데이터)' + (extra ? ' ' + extra : '');
    if (O.banner) O.banner(msg, 'gb-demo');
  }
  // 다른 메뉴로 가면 이 모듈의 띠를 내린다
  window.addEventListener('hashchange', function () {
    var p = location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
    if (['gonggu', 'samples', 'settle', 'stats'].indexOf(p) < 0 && O.banner) O.banner('', 'gb-demo');
  });
  // 위 검색줄(틀)을 쓴다. 화면을 바꾸면 틀이 검색어를 비우므로 상태도 같이 비운다.
  function topSearch(st, ph, fn) {
    st.q = '';
    if (O.onSearch) O.onSearch(function (q) { st.q = q; st.page = 1; fn(); }, ph);
  }
  function demoTag() { return D.demo ? '<span class="badge warn m-gb-demo">예시</span>' : ''; }
  function pager(total, st, onChange) {
    var pages = Math.max(1, Math.ceil(total / st.size));
    if (st.page > pages) st.page = pages;
    var el = h('<div class="tbl-foot m-gb-pager"><span>총 ' + num(total) + '개</span><span class="m-gb-grow"></span>' +
      '<select class="input m-gb-size" aria-label="한 쪽에 보일 개수">' + [50, 100, 300].map(function (n) { return '<option value="' + n + '"' + (n === st.size ? ' selected' : '') + '>' + n + '개씩</option>'; }).join('') + '</select>' +
      '<button class="btn sm" data-p="-1"' + (st.page <= 1 ? ' disabled' : '') + '>이전</button><span>' + st.page + ' / ' + pages + '</span>' +
      '<button class="btn sm" data-p="1"' + (st.page >= pages ? ' disabled' : '') + '>다음</button></div>');
    el.querySelector('select').onchange = function () { st.size = Number(this.value); st.page = 1; onChange(); };
    el.querySelectorAll('[data-p]').forEach(function (b) { b.onclick = function () { st.page += Number(b.dataset.p); onChange(); }; });
    return el;
  }
  function chips(opts, cur, onPick) {
    var el = h('<div class="chips"></div>');
    opts.forEach(function (o) {
      var b = h('<button type="button" class="chip' + (o[0] === cur ? ' on' : '') + '">' + esc(o[1]) + (o[2] !== undefined ? '<em>' + o[2] + '</em>' : '') + '</button>');
      b.onclick = function () { onPick(o[0]); };
      el.appendChild(b);
    });
    return el;
  }
  function searchBox(st, ph, onChange) {
    var el = h('<label class="search m-gb-search">' + ico('search') + '<input type="search" placeholder="' + esc(ph) + '" aria-label="검색"></label>');
    var i = el.querySelector('input'); i.value = st.q || '';
    i.oninput = function () { st.q = i.value; st.page = 1; onChange(); };
    return el;
  }
  function loading(el) { el.innerHTML = '<div class="empty"><b>불러오는 중…</b></div>'; }
  function sellerOptions() { return D.sellers.map(function (s) { return '<option value="' + esc(s.name) + '">' + esc(s.handle ? '@' + s.handle : '') + '</option>'; }).join(''); }
  function sellerIdByName(name) { var s = D.sellers.find(function (x) { return x.name === name; }); return s ? s.id : null; }
  function modal(opts) {
    if (O.modal) return O.modal(opts);
    // 틀이 아직 modal 을 안 주면 간단한 창
    var d = h('<dialog class="' + (opts.wide ? 'wide' : '') + '"><div class="dlg"><div class="dlg-h"><h2></h2><button class="x" type="button">×</button></div><div class="dlg-b"></div><div class="dlg-f"></div></div></dialog>');
    d.querySelector('h2').textContent = opts.title || '';
    var b = d.querySelector('.dlg-b'); if (typeof opts.body === 'string') b.innerHTML = opts.body; else b.appendChild(opts.body);
    var close = function () { d.close(); d.remove(); };
    d.querySelector('.x').onclick = close;
    (opts.actions || []).forEach(function (a) { var btn = h('<button class="btn' + (a.primary ? ' pri' : '') + '" type="button"></button>'); btn.textContent = a.label; btn.onclick = function () { a.onClick ? a.onClick(close) : close(); }; d.querySelector('.dlg-f').appendChild(btn); });
    document.body.appendChild(d); d.showModal();
    return close;
  }
  function ask(t, b, ok) { return O.confirm ? O.confirm(t, b, ok) : Promise.resolve(window.confirm(t + '\n' + b)); }
  function csvOut(rows, name) {
    if (O.csv) return O.csv(rows, name);
    var s = '﻿' + rows.map(function (r) { return r.map(function (v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'text/csv' })); a.download = name; a.click();
  }
  async function xlsxOut(sheets, name) {
    try {
      var X = await xlsx();
      var wb = X.utils.book_new();
      sheets.forEach(function (s) { var ws = X.utils.aoa_to_sheet(s.rows); ws['!cols'] = s.cols || s.rows[0].map(function () { return { wch: 14 }; }); X.utils.book_append_sheet(wb, ws, s.name.slice(0, 31)); });
      X.writeFile(wb, name);
    } catch (e) { toast('엑셀을 못 만들어 CSV 로 받아요', true); csvOut(sheets[0].rows, name.replace(/\.xlsx$/, '.csv')); }
  }
  function fileSafe(s) { return String(s || '').replace(/[\\/:*?"<>|]+/g, '_').trim() || '이름없음'; }

  /* ================================================================
   * 1) 공동구매 현황
   * ================================================================ */
  var GS = { q: '', st: 'all', view: 'list', page: 1, size: 50, month: today().slice(0, 7) };

  function renderGonggu(el, params) {
    loading(el);
    Promise.all([load(), calcReady]).then(function () {
      var p1 = params && params.path && params.path[1];
      if (p1 === 'new') return campaignForm(null, function (c) { O.go('gonggu/' + c.id); }, function () { O.go('gonggu'); });
      if (p1) return renderCampaign(el, p1, params.query || {});
      renderGongguList(el);
    });
  }

  function renderGongguList(el) {
    dirty(); demoBanner();
    var t = today(), month = t.slice(0, 7);
    var cs = D.campaigns.slice();
    var cnt = { all: cs.length, scheduled: 0, active: 0, ended: 0 };
    cs.forEach(function (c) { cnt[cStatus(c)]++; });
    var monthSales = 0, waiting = 0;
    cs.forEach(function (c) {
      ordersOf(c.id).forEach(function (o) {
        if (o.ship_status === 'ready') waiting++;
        if (o.ship_status !== 'canceled' && String(o.ordered_at || '').slice(0, 7) === month) monthSales += orderAmount(c, o);
      });
    });
    el.innerHTML = '';
    el.appendChild(h('<div class="head"><div><h1>공동구매 현황 ' + demoTag() + '</h1><p>진행 중 · 예정 공동구매 일정과 주문 · 매출 · 배송 현황을 한곳에서 봐요.</p></div>' +
      '<div class="acts"><button class="btn" data-a="csv">' + ico('download') + 'CSV 받기</button><button class="btn pri" data-a="new">' + ico('plus') + '공동구매 만들기</button></div></div>'));
    el.appendChild(h('<div class="kpis">' +
      kpi('진행 중', cnt.active, '개', '오늘 기준') + kpi('예정', cnt.scheduled, '개', '시작 전') +
      kpi('이번 달 매출', num(monthSales), '원', '취소 뺀 주문 금액') + kpi('배송 준비', waiting, '건', '아직 안 보낸 주문') + '</div>'));
    var tb = h('<div class="toolbar"></div>');
    tb.appendChild(chips([['all', '전체', cnt.all], ['scheduled', '대기', cnt.scheduled], ['active', '진행 중', cnt.active], ['ended', '종료', cnt.ended]], GS.st, function (v) { GS.st = v; GS.page = 1; renderGongguList(el); }));
    tb.appendChild(h('<span class="m-gb-grow"></span>'));
    tb.appendChild(chips([['list', '목록'], ['cal', '달력']], GS.view, function (v) { GS.view = v; renderGongguList(el); }));
    el.appendChild(tb);
    var body = h('<div></div>'); el.appendChild(body);
    el.querySelector('[data-a="new"]').onclick = function () { O.go('gonggu/new'); };
    el.querySelector('[data-a="csv"]').onclick = function () {
      var rows = [['공동구매명', '셀러', '공급사', '시작', '끝', '판매 채널', '상태', '주문', '판매수량', '매출', '배송 준비', '배송 중', '배송 완료', '취소']];
      filtered().forEach(function (c) { var a = agg(c); rows.push([c.name, c.seller_name, c.supplier_name, c.start_date, c.end_date, CH[c.channel], ST[cStatus(c)], a.orders, a.qty, a.sales, a.ship.ready, a.ship.shipped, a.ship.delivered, a.ship.canceled]); });
      csvOut(rows, '공동구매_현황_' + today() + '.csv');
    };
    topSearch(GS, '공동구매명 · 셀러 · 상품 검색', function () { drawBody(); });

    function filtered() {
      var q = norm(GS.q).toLowerCase();
      return cs.filter(function (c) {
        if (GS.st !== 'all' && cStatus(c) !== GS.st) return false;
        if (!q) return true;
        return [c.name, c.seller_name, c.supplier_name].concat((c.items || []).map(function (i) { return i.product_name + ' ' + i.option_name; })).join(' ').toLowerCase().indexOf(q) >= 0;
      }).sort(function (a, b) { return String(b.start_date || '').localeCompare(String(a.start_date || '')); });
    }
    function drawBody() {
      body.innerHTML = '';
      var list = filtered();
      if (GS.view === 'cal') { body.appendChild(calendar(GS, list.map(function (c) { return { id: c.id, from: c.start_date, to: c.end_date || c.start_date, label: c.name, sub: c.seller_name, tone: cStatus(c) }; }), function (id) { O.go('gonggu/' + id); }, function () { drawBody(); })); return; }
      if (!list.length) { body.appendChild(h('<div class="card empty"><b>공동구매가 없어요</b>' + (cs.length ? '검색 · 필터를 바꿔 보세요.' : '오른쪽 위 \'공동구매 만들기\'로 첫 공동구매를 등록해 보세요.') + '</div>')); return; }
      var page = list.slice((GS.page - 1) * GS.size, GS.page * GS.size);
      var card = h('<div class="card"><div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>공동구매명</th><th>셀러</th><th>진행 기간</th><th>판매 채널</th><th>상태</th><th class="r">주문</th><th class="r">매출</th><th>배송 현황</th></tr></thead><tbody></tbody></table></div></div>');
      var tbody = card.querySelector('tbody');
      page.forEach(function (c) {
        var a = agg(c), s = cStatus(c);
        var tr = h('<tr class="m-gb-click"><td class="first"><div class="stack"><b>' + esc(c.name) + autoTag(c) + '</b><small>' + esc(prodSummary(c)) + '</small></div></td>' +
          '<td data-l="셀러">' + esc(c.seller_name || '-') + '</td>' +
          '<td data-l="진행 기간" class="nowrap">' + sdate(c.start_date) + ' ~ ' + (c.end_date ? sdate(c.end_date) : (isAuto(c) ? '판매 중' : '-')) + dday(c) + '</td>' +
          '<td data-l="판매 채널">' + esc(CH[c.channel] || '-') + '</td>' +
          '<td data-l="상태"><span class="badge ' + ST_B[s] + '">' + ST[s] + '</span></td>' +
          '<td data-l="주문" class="r num">' + num(a.orders) + '건</td>' +
          '<td data-l="매출" class="r num">' + won(a.sales) + (a.est ? ' <span class="m-gb-est" title="금액이 빈 주문은 수량 × 공구가로 계산">계산</span>' : '') + '</td>' +
          '<td data-l="배송 현황">' + shipBar(a.ship) + '</td></tr>');
        tr.onclick = function () { O.go('gonggu/' + c.id); };
        tbody.appendChild(tr);
      });
      card.appendChild(pager(list.length, GS, drawBody));
      body.appendChild(card);
    }
    drawBody();
  }
  function kpiH(l, v, unit, sHtml) { return '<div class="card kpi"><div class="l">' + esc(l) + '</div><div class="v num">' + esc(String(v)) + '<small>' + esc(unit) + '</small></div><div class="s">' + (sHtml || '') + '</div></div>'; }   // 아래 줄에 ▲▼ 표시를 넣는 판
  function kpi(l, v, unit, s) { return '<div class="card kpi"><div class="l">' + esc(l) + '</div><div class="v num">' + esc(String(v)) + '<small>' + esc(unit) + '</small></div><div class="s">' + esc(s || '') + '</div></div>'; }
  function prodSummary(c) {
    var names = []; (c.items || []).forEach(function (i) { if (i.product_name && names.indexOf(i.product_name) < 0) names.push(i.product_name); });
    return names.length ? names[0] + (names.length > 1 ? ' 외 ' + (names.length - 1) + '개' : '') : '상품 미정';
  }
  function dday(c) {
    var t = today(), s = cStatus(c);
    if (s === 'scheduled' && c.start_date) return ' <span class="m-gb-dd">D-' + dayDiff(t, c.start_date) + '</span>';
    if (s === 'active' && c.end_date) return ' <span class="m-gb-dd on">' + (dayDiff(t, c.end_date) === 0 ? '오늘 끝' : dayDiff(t, c.end_date) + '일 남음') + '</span>';
    return '';
  }
  function shipBar(s) {
    var tot = s.ready + s.shipped + s.delivered;
    if (!tot && !s.canceled) return '<span class="muted small">주문 없음</span>';
    function w(n) { return tot ? (n / tot * 100).toFixed(1) : 0; }
    return '<div class="m-gb-ship" title="준비 ' + s.ready + ' · 배송 중 ' + s.shipped + ' · 완료 ' + s.delivered + ' · 취소 ' + s.canceled + '">' +
      '<div class="m-gb-shipbar"><i class="d" style="width:' + w(s.delivered) + '%"></i><i class="s" style="width:' + w(s.shipped) + '%"></i><i class="r" style="width:' + w(s.ready) + '%"></i></div>' +
      '<small>완료 ' + s.delivered + ' · 중 ' + s.shipped + ' · 준비 ' + s.ready + (s.canceled ? ' · 취소 ' + s.canceled : '') + '</small></div>';
  }

  // 달력 (공동구매 · 정산 같이 씀). evs: [{id, from, to, label, sub, tone}]
  function calendar(st, evs, onOpen, redraw) {
    var y = Number(st.month.slice(0, 4)), m = Number(st.month.slice(5, 7)) - 1;
    var first = new Date(y, m, 1), start = new Date(y, m, 1 - first.getDay());
    var wrap = h('<div class="card m-gb-cal"><div class="m-gb-cal-h"><button class="btn sm" data-m="-1">' + ico('chev') + '</button><b>' + y + '년 ' + (m + 1) + '월</b><button class="btn sm" data-m="1">' + ico('chev') + '</button><button class="btn sm ghost" data-m="0">오늘</button></div>' +
      '<div class="m-gb-cal-g">' + ['일', '월', '화', '수', '목', '금', '토'].map(function (d) { return '<div class="m-gb-cal-w">' + d + '</div>'; }).join('') + '</div></div>');
    var g = wrap.querySelector('.m-gb-cal-g'), t = today();
    for (var i = 0; i < 42; i++) {
      var d = new Date(start); d.setDate(start.getDate() + i);
      var ds = ymd(d);
      var cell = h('<div class="m-gb-cal-d' + (d.getMonth() !== m ? ' out' : '') + (ds === t ? ' today' : '') + '"><span class="n">' + d.getDate() + '</span></div>');
      var on = evs.filter(function (e) { return e.from && e.from <= ds && (e.to || e.from) >= ds; });
      on.slice(0, 3).forEach(function (e) {
        var isStart = e.from === ds || d.getDay() === 0;
        var b = h('<button type="button" class="m-gb-ev t-' + esc(e.tone || '') + (isStart ? ' st' : '') + '" title="' + esc(e.label + (e.sub ? ' · ' + e.sub : '')) + '">' + (isStart ? esc(e.label) : '&nbsp;') + '</button>');
        b.onclick = (function (id) { return function () { onOpen(id); }; })(e.id);
        cell.appendChild(b);
      });
      if (on.length > 3) cell.appendChild(h('<span class="m-gb-more">+' + (on.length - 3) + '</span>'));
      g.appendChild(cell);
    }
    wrap.querySelectorAll('[data-m]').forEach(function (b) {
      b.onclick = function () {
        var k = Number(b.dataset.m);
        if (!k) st.month = today().slice(0, 7);
        else { var nd = new Date(y, m + k, 1); st.month = nd.getFullYear() + '-' + pad(nd.getMonth() + 1); }
        redraw();
      };
    });
    return wrap;
  }

  /* ---------- 공동구매 만들기 · 고치기 ---------- */
  function campaignForm(c, onSaved, onCancel) {
    var isNew = !c;
    c = c ? JSON.parse(JSON.stringify(c)) : { channel: 'own', seller_rate_mode: 'same', supplier_mode: 'rate', supplier_rate_mode: 'same', pay_fee_bearer: 'company', items: [], events: [], max_events: 5, start_date: today(), end_date: addDays(today(), 6) };
    var f = h('<form class="m-gb-form" novalidate>' +
      '<fieldset class="fs"><legend>기본 정보</legend>' +
      '<div class="field"><label>공동구매명<span class="req">*</span></label><input class="input" name="name" maxlength="120" required placeholder="예: 12월 겨울 니트 공구"></div>' +
      '<div class="row2"><div class="field"><label>셀러</label><input class="input" name="seller_name" list="mGbSellers" maxlength="100" placeholder="셀러 목록에서 고르거나 이름 입력"><datalist id="mGbSellers">' + sellerOptions() + '</datalist></div>' +
      '<div class="field"><label>공급사 (브랜드)</label><input class="input" name="supplier_name" maxlength="100"></div></div>' +
      '<div class="row3"><div class="field"><label>시작일</label><input class="input" type="date" name="start_date"></div><div class="field"><label>종료일</label><input class="input" type="date" name="end_date"></div>' +
      '<div class="field"><label>판매 채널</label><select class="input" name="channel"><option value="own">자사몰 (돈이 우리에게)</option><option value="seller">셀러몰 (돈이 셀러에게)</option></select></div></div>' +
      '<div class="row3"><div class="field"><label>상태</label><select class="input" name="status"><option value="">날짜로 저절로</option><option value="scheduled">대기</option><option value="active">진행 중</option><option value="ended">종료</option></select></div>' +
      '<div class="field"><label>담당자</label><input class="input" name="manager" maxlength="50"></div><div class="field"><label>판매 주소</label><input class="input" name="channel_url" placeholder="https://"></div></div>' +
      '</fieldset>' +
      '<fieldset class="fs"><legend>정산 조건</legend>' +
      '<div class="row3"><div class="field"><label>셀러 수수료</label><select class="input" name="seller_rate_mode"><option value="same">모든 옵션 동일</option><option value="option">옵션별 다르게</option></select></div>' +
      '<div class="field m-gb-same-s"><label>셀러 수수료 %</label><input class="input" type="number" step="0.01" min="0" max="100" name="seller_rate" placeholder="예: 20"></div><div></div></div>' +
      '<div class="row3"><div class="field"><label>공급사 정산 방식</label><select class="input" name="supplier_mode"><option value="rate">공급사 수수료 %</option><option value="cost">매입가 (옵션별 단가)</option></select></div>' +
      '<div class="field m-gb-rate-only"><label>공급사 수수료</label><select class="input" name="supplier_rate_mode"><option value="same">모든 옵션 동일</option><option value="option">옵션별 다르게</option></select></div>' +
      '<div class="field m-gb-same-p"><label>공급사 수수료 %</label><input class="input" type="number" step="0.01" min="0" max="100" name="supplier_rate" placeholder="예: 30"></div></div>' +
      '<div class="row3"><div class="field"><label>결제 수수료 %</label><input class="input" type="number" step="0.01" min="0" max="100" name="pay_fee_rate" placeholder="예: 3.3"></div>' +
      '<div class="field"><label>결제 수수료 부담</label><select class="input" name="pay_fee_bearer"><option value="company">브라이트비드</option><option value="seller">셀러</option><option value="supplier">공급사</option></select></div><div></div></div>' +
      '</fieldset>' +
      '<fieldset class="fs"><legend>상품 · 옵션 · 공구가</legend>' +
      '<div class="toolbar"><select class="input m-gb-prod"><option value="">카탈로그 상품 불러오기…</option>' + D.products.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>'; }).join('') + '</select>' +
      '<button class="btn sm" type="button" data-a="row">' + ico('plus') + '옵션 줄 직접 추가</button></div>' +
      '<div class="opt-ed m-gb-items"><table><thead><tr><th>상품</th><th>옵션</th><th style="width:100px">공구가</th><th style="width:100px" class="m-gb-cost">매입가</th><th style="width:76px" class="m-gb-sr">셀러 %</th><th style="width:76px" class="m-gb-pr">공급사 %</th><th style="width:36px"></th></tr></thead><tbody></tbody></table></div>' +
      '<p class="muted small">공구가는 소비자가 내는 값(VAT 포함)이에요. 주문 금액이 빈 줄만 이 값으로 매출을 채워요.</p>' +
      '</fieldset>' +
      '<div class="field"><label>메모</label><textarea class="input" name="memo" maxlength="2000"></textarea></div></form>');
    ['name', 'seller_name', 'supplier_name', 'start_date', 'end_date', 'channel', 'status', 'manager', 'channel_url', 'seller_rate_mode', 'seller_rate', 'supplier_mode', 'supplier_rate_mode', 'supplier_rate', 'pay_fee_rate', 'pay_fee_bearer', 'memo'].forEach(function (k) {
      var i = f.querySelector('[name="' + k + '"]'); if (i) i.value = c[k] == null ? '' : c[k];
    });
    var auto = isAuto(c);
    if (auto) {
      ['name', 'start_date', 'end_date', 'channel', 'channel_url', 'status'].forEach(function (k) { var i = f.querySelector('[name="' + k + '"]'); if (i) { i.disabled = true; i.title = '블로그페이에서 저절로 맞춰져요'; } });
      f.insertBefore(h('<div class="notice">' + ico('info') + '블로그페이 상품이라 이름 · 기간 · 옵션 · 공구가는 저절로 맞춰져요. 수수료 · 매입가만 고칠 수 있어요.</div>'), f.firstChild);
      f.querySelector('.m-gb-prod').hidden = true; f.querySelector('[data-a="row"]').hidden = true;
    }
    var tbody = f.querySelector('.m-gb-items tbody');
    function rowEl(it) {
      var tr = h('<tr><td><input class="input" data-k="product_name"></td><td><input class="input" data-k="option_name"></td>' +
        '<td><input class="input" type="number" min="0" data-k="gb_price"></td><td class="m-gb-cost"><input class="input" type="number" min="0" data-k="cost_price"></td>' +
        '<td class="m-gb-sr"><input class="input" type="number" step="0.01" min="0" max="100" data-k="seller_rate"></td><td class="m-gb-pr"><input class="input" type="number" step="0.01" min="0" max="100" data-k="supplier_rate"></td>' +
        '<td><button class="x" type="button" title="줄 지우기">' + ico('x') + '</button></td></tr>');
      tr.querySelectorAll('[data-k]').forEach(function (i) { i.value = it[i.dataset.k] == null ? '' : it[i.dataset.k]; });
      tr.dataset.pid = it.product_id || '';
      tr.querySelector('.x').onclick = function () { tr.remove(); };
      if (auto) { ['product_name', 'option_name', 'gb_price'].forEach(function (k) { tr.querySelector('[data-k="' + k + '"]').disabled = true; }); tr.querySelector('.x').hidden = true; }
      tbody.appendChild(tr);
    }
    (c.items || []).forEach(rowEl);
    f.querySelector('[data-a="row"]').onclick = function () { rowEl({}); };
    f.querySelector('.m-gb-prod').onchange = function () {
      var p = D.products.find(function (x) { return x.id === this.value; }, this); this.value = '';
      if (!p) return;
      var opts = p.options.length ? p.options : [{ name: '단품', sale_price: p.price }];
      opts.forEach(function (o) { rowEl({ product_id: p.id, product_name: p.name, option_name: o.name || '단품', gb_price: o.sale_price != null ? o.sale_price : p.price, cost_price: p.cost, seller_rate: o.commission_rate }); });
    };
    function sync() {
      var sm = val(f, 'seller_rate_mode'), pm = val(f, 'supplier_mode'), prm = val(f, 'supplier_rate_mode');
      f.querySelector('.m-gb-same-s').hidden = sm === 'option';
      f.querySelector('.m-gb-rate-only').hidden = pm === 'cost';
      f.querySelector('.m-gb-same-p').hidden = pm === 'cost' || prm === 'option';
      f.classList.toggle('m-gb-no-sr', sm !== 'option');
      f.classList.toggle('m-gb-no-pr', pm === 'cost' || prm !== 'option');
      f.classList.toggle('m-gb-no-cost', pm !== 'cost');
    }
    f.addEventListener('change', sync); sync();
    var close = modal({
      title: isNew ? '공동구매 만들기' : '공동구매 고치기', wide: true, body: f,
      actions: [{ label: '취소', onClick: function (cl) { cl(); if (onCancel) onCancel(); } }, {
        label: '저장', primary: true, onClick: async function (cl) {
          var name = val(f, 'name');
          if (!name) { toast('공동구매명을 넣어 주세요', true); f.querySelector('[name="name"]').focus(); return; }
          var sd = val(f, 'start_date'), ed = val(f, 'end_date');
          if (sd && ed && ed < sd) { toast('종료일이 시작일보다 앞이에요', true); return; }
          var items = [];
          tbody.querySelectorAll('tr').forEach(function (tr) {
            var it = { product_id: tr.dataset.pid || null };
            tr.querySelectorAll('[data-k]').forEach(function (i) { var v = i.value.trim(); it[i.dataset.k] = i.type === 'number' ? (v === '' ? null : Number(v)) : v; });
            if (it.product_name || it.option_name) items.push(it);
          });
          var row = {
            id: c.id, name: name, seller_name: val(f, 'seller_name') || null, seller_id: sellerIdByName(val(f, 'seller_name')) || c.seller_id || null,
            supplier_name: val(f, 'supplier_name') || null, start_date: sd || null, end_date: ed || null, channel: val(f, 'channel'), status: val(f, 'status') || null,
            manager: val(f, 'manager') || null, channel_url: val(f, 'channel_url') || null,
            seller_rate_mode: val(f, 'seller_rate_mode'), seller_rate: nval(f, 'seller_rate'), supplier_mode: val(f, 'supplier_mode'),
            supplier_rate_mode: val(f, 'supplier_rate_mode'), supplier_rate: nval(f, 'supplier_rate'), pay_fee_rate: nval(f, 'pay_fee_rate'), pay_fee_bearer: val(f, 'pay_fee_bearer'),
            items: items, memo: val(f, 'memo') || null, events: c.events || [], max_events: c.max_events || 5
          };
          if (!row.id) delete row.id;
          if (auto) {
            // 자동 칸은 보내지 않는다. 옵션은 지금 데이터를 다시 읽어 사람이 넣는 값(수수료 · 매입가)만 옵션 이름으로 얹는다.
            ['name', 'start_date', 'end_date', 'channel', 'channel_url', 'status'].forEach(function (k) { delete row[k]; });
            var mine = {}; items.forEach(function (it) { mine[norm(it.option_name)] = it; });
            var fresh = c.items || [];
            if (!D.demo) { var fr = await O.sb.from(TABLES.campaigns).select('items').eq('id', c.id).single(); if (!fr.error && fr.data) fresh = fr.data.items || []; }
            row.items = fresh.map(function (it) { var m = mine[norm(it.option_name)]; return m ? Object.assign({}, it, { cost_price: m.cost_price, seller_rate: m.seller_rate, supplier_rate: m.supplier_rate }) : it; });
            if (!D.demo) { var up = await O.sb.from(TABLES.campaigns).update(row).eq('id', c.id).select().single(); if (up.error) { toast('저장 못 했어요: ' + up.error.message, true); return; } Object.assign(c, up.data); var ix = D.campaigns.findIndex(function (x) { return x.id === c.id; }); if (ix >= 0) D.campaigns[ix] = up.data; dirty(); cl(); toast('저장했어요'); if (onSaved) onSaved(up.data); return; }
          }
          try { var saved = await save('campaigns', row); dirty(); cl(); toast('저장했어요'); if (onSaved) onSaved(saved); } catch (e) { /* 알림은 save 가 띄움 */ }
        }
      }]
    });
    return close;
  }

  /* ---------- 공동구매 상세 ---------- */
  function renderCampaign(el, id, query) {
    var c = campaignById(id);
    if (!c) { el.innerHTML = '<div class="card empty"><b>공동구매를 찾지 못했어요</b><a href="#/gonggu">목록으로</a></div>'; return; }
    dirty(); demoBanner();
    var tab = query.tab || 'orders';
    var a = agg(c), s = cStatus(c);
    el.innerHTML = '';
    el.appendChild(h('<a class="back" href="#/gonggu">' + ico('chev') + '공동구매 현황</a>'));
    var head = h('<div class="head"><div><h1>' + esc(c.name) + ' ' + demoTag() + autoTag(c) + ' <span class="badge ' + ST_B[s] + '">' + ST[s] + '</span></h1>' +
      '<p>' + esc(c.seller_name || '셀러 미정') + ' · ' + sdate(c.start_date) + ' ~ ' + sdate(c.end_date) + ' · ' + esc(CH[c.channel] || '') + (c.supplier_name ? ' · 공급사 ' + esc(c.supplier_name) : '') + (c.manager ? ' · 담당 ' + esc(c.manager) : '') + '</p></div>' +
      '<div class="acts"><button class="btn" data-a="edit">' + ico('edit') + '고치기</button><button class="btn" data-a="stats">' + ico('chart') + '상세 리포트</button><button class="btn pri" data-a="settle">정산서 만들기</button><button class="btn ghost bad" data-a="del" title="지우기">' + ico('trash') + '</button></div></div>');
    el.appendChild(head);
    head.querySelector('[data-a="edit"]').onclick = function () { campaignForm(c, function () { renderCampaign(el, id, query); }); };
    head.querySelector('[data-a="stats"]').onclick = function () { O.go('stats?c=' + c.id); };
    head.querySelector('[data-a="settle"]').onclick = function () { O.go('settle/new?c=' + c.id); };
    if (isAuto(c)) el.appendChild(h('<div class="notice">' + ico('info') + '블로그페이 상품이에요. 이름 · 기간 · 옵션 · 공구가 · 주문은 2분마다 저절로 맞춰져요. 수수료 · 매입가 · 공급사 · 담당자 · 메모 · 증정 이벤트만 여기서 고쳐요.</div>'));
    head.querySelector('[data-a="del"]').onclick = async function () {
      if (!(await ask('공동구매를 지울까요?', '목록에서 사라져요. 주문 · 정산서 기록은 남아요.' + (isAuto(c) ? ' 블로그페이에서 계속 판매 중이면 주문은 계속 들어와요.' : ''), '지우기'))) return;
      await remove('campaigns', c.id, true); toast('지웠어요'); O.go('gonggu');
    };
    el.appendChild(h('<div class="kpis">' + kpi('주문', num(a.orders), '건', '취소 뺀 주문번호 수') + kpi('판매수량', num(a.qty), '개', '') +
      kpi('매출', num(a.sales), '원', a.est ? '일부는 수량 × 공구가로 계산' : '올린 주문 금액 합') +
      kpi('배송 완료', a.ship.delivered + ' / ' + (a.ship.ready + a.ship.shipped + a.ship.delivered), '건', '준비 ' + a.ship.ready + ' · 배송 중 ' + a.ship.shipped + (a.ship.canceled ? ' · 취소 ' + a.ship.canceled : '')) + '</div>'));
    var tabs = h('<div class="tabs"></div>');
    [['orders', '주문 · 배송'], ['items', '상품 · 조건'], ['events', '증정 이벤트'], ['settle', '정산서']].forEach(function (t) {
      var b = h('<a class="tab' + (t[0] === tab ? ' on' : '') + '" href="#/gonggu/' + esc(c.id) + '?tab=' + t[0] + '">' + t[1] + '</a>');
      tabs.appendChild(b);
    });
    el.appendChild(tabs);
    var body = h('<div></div>'); el.appendChild(body);
    if (tab === 'items') return campaignItems(body, c);
    if (tab === 'events') return campaignEvents(body, c, function () { renderCampaign(el, id, query); });
    if (tab === 'settle') return campaignSettles(body, c);
    campaignOrders(body, c, function () { renderCampaign(el, id, query); });
  }

  function campaignItems(body, c) {
    var sr = c.seller_rate_mode === 'option' ? '옵션별' : (c.seller_rate != null ? c.seller_rate + '%' : '-');
    var pr = c.supplier_mode === 'cost' ? '매입가 (옵션별 단가)' : (c.supplier_rate_mode === 'option' ? '옵션별 %' : (c.supplier_rate != null ? c.supplier_rate + '%' : '-'));
    body.appendChild(h('<div class="card m-gb-pad"><div class="kv">' +
      '<div>판매 채널</div><div>' + esc(CH[c.channel] || '-') + (c.channel_url ? ' · <a href="' + esc(c.channel_url) + '" target="_blank" rel="noopener">열기</a>' : '') + '</div>' +
      '<div>셀러 수수료</div><div>' + esc(sr) + '</div><div>공급사 정산</div><div>' + esc(pr) + '</div>' +
      '<div>결제 수수료</div><div>' + (c.pay_fee_rate != null ? esc(c.pay_fee_rate) + '% · ' : '') + esc(BEARER[c.pay_fee_bearer] || '-') + ' 부담</div>' +
      '<div>메모</div><div>' + esc(c.memo || '-') + '</div></div></div>'));
    var items = c.items || [];
    var card = h('<div class="card" style="margin-top:16px"><div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>상품</th><th>옵션</th><th class="r">공구가</th>' + (c.supplier_mode === 'cost' ? '<th class="r">매입가</th>' : '') + (c.seller_rate_mode === 'option' ? '<th class="r">셀러 %</th>' : '') + (c.supplier_mode !== 'cost' && c.supplier_rate_mode === 'option' ? '<th class="r">공급사 %</th>' : '') + '</tr></thead><tbody></tbody></table></div></div>');
    var tb = card.querySelector('tbody');
    if (!items.length) tb.appendChild(h('<tr><td colspan="6" class="empty">아직 상품 · 옵션이 없어요. 위 \'고치기\'에서 넣어 주세요.</td></tr>'));
    items.forEach(function (i) {
      tb.appendChild(h('<tr><td class="first">' + esc(i.product_name || '-') + '</td><td data-l="옵션">' + esc(i.option_name || '-') + '</td><td data-l="공구가" class="r num">' + won(i.gb_price) + '</td>' +
        (c.supplier_mode === 'cost' ? '<td data-l="매입가" class="r num">' + won(i.cost_price) + '</td>' : '') +
        (c.seller_rate_mode === 'option' ? '<td data-l="셀러 %" class="r">' + (i.seller_rate != null ? esc(i.seller_rate) + '%' : '-') + '</td>' : '') +
        (c.supplier_mode !== 'cost' && c.supplier_rate_mode === 'option' ? '<td data-l="공급사 %" class="r">' + (i.supplier_rate != null ? esc(i.supplier_rate) + '%' : '-') + '</td>' : '') + '</tr>'));
    });
    body.appendChild(card);
  }

  var OS = { q: '', st: 'all', page: 1, size: 50 };
  function campaignOrders(body, c, refresh) {
    var all = ordersOf(c.id);
    var bar = h('<div class="toolbar"></div>');
    bar.appendChild(searchBox(OS, '주문번호 · 옵션 · 주문자', function () { draw(); }));
    var cnt = { all: all.length }; Object.keys(SHIP).forEach(function (k) { cnt[k] = all.filter(function (o) { return (o.ship_status || 'ready') === k; }).length; });
    bar.appendChild(chips([['all', '전체', cnt.all]].concat(Object.keys(SHIP).map(function (k) { return [k, SHIP[k], cnt[k]]; })), OS.st, function (v) { OS.st = v; OS.page = 1; campaignOrders(clear(body), c, refresh); }));
    bar.appendChild(h('<span class="m-gb-grow"></span>'));
    var auto = isAuto(c);
    var up = h('<label class="btn"' + (auto ? ' hidden' : '') + '>' + ico('upload') + '주문 올리기 (CSV · 엑셀)<input type="file" accept=".csv,.xlsx,.xls,text/csv" hidden></label>');
    up.querySelector('input').onchange = function () { var file = this.files[0]; this.value = ''; if (file) importOrders(c, file, refresh); };
    bar.appendChild(up);
    var add = h('<button class="btn"' + (auto ? ' hidden' : '') + '>' + ico('plus') + '주문 입력</button>'); add.onclick = function () { orderForm(c, null, refresh); }; bar.appendChild(add);
    var dl = h('<button class="btn">' + ico('download') + 'CSV</button>');
    dl.onclick = function () {
      var rows = [['주문번호', '주문일', '마켓', '옵션', '수량', '금액', '주문자', '배송 상태', '송장번호']];
      all.forEach(function (o) { rows.push([o.order_no, o.ordered_at, o.market, o.option_name, o.qty, o.amount, o.buyer, SHIP[o.ship_status], o.tracking_no]); });
      csvOut(rows, fileSafe(c.name) + '_주문_' + today() + '.csv');
    };
    bar.appendChild(dl);
    body.appendChild(bar);
    if (auto) body.appendChild(h('<p class="muted small m-gb-help">블로그페이 주문은 2분마다 저절로 들어오고, 30분마다 지난 35일을 다시 맞춰요. 배송 상태 · 송장도 블로그페이 값을 따라요.</p>'));
    else body.appendChild(h('<p class="muted small m-gb-help">올릴 파일 첫 줄(머리)에 <b>주문번호 · 옵션 · 수량 · 금액</b> 칸이 있으면 돼요. 마켓 · 주문일 · 주문자 · 배송상태 · 송장번호 칸은 있으면 같이 넣어요. 같은 주문번호 + 옵션은 덮어써요.</p>'));
    var box = h('<div></div>'); body.appendChild(box);
    function draw() {
      box.innerHTML = '';
      var q = norm(OS.q).toLowerCase();
      var list = all.filter(function (o) {
        if (OS.st !== 'all' && (o.ship_status || 'ready') !== OS.st) return false;
        return !q || [o.order_no, o.option_name, o.buyer, o.market].join(' ').toLowerCase().indexOf(q) >= 0;
      }).sort(function (a, b) { return String(b.ordered_at || '').localeCompare(String(a.ordered_at || '')) || String(b.order_no).localeCompare(String(a.order_no)); });
      if (!list.length) { box.appendChild(h('<div class="card empty"><b>주문이 없어요</b>주문을 직접 입력하거나 마켓에서 받은 파일을 올려 주세요.</div>')); return; }
      var card = h('<div class="card"><div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>주문번호</th><th>주문일</th><th>마켓</th><th>옵션</th><th class="r">수량</th><th class="r">금액</th><th>배송 상태</th><th></th></tr></thead><tbody></tbody></table></div></div>');
      var tb = card.querySelector('tbody');
      list.slice((OS.page - 1) * OS.size, OS.page * OS.size).forEach(function (o) {
        var known = (c.items || []).some(function (i) { return norm(i.option_name) === norm(o.option_name); });
        var tr = h('<tr' + (o.ship_status === 'canceled' ? ' class="dim"' : '') + '><td class="first"><div class="stack"><b class="num">' + esc(o.order_no || '-') + '</b><small>' + esc(o.buyer || '') + '</small></div></td>' +
          '<td data-l="주문일" class="nowrap">' + sdate(o.ordered_at) + '</td><td data-l="마켓">' + esc(o.market || '-') + '</td>' +
          '<td data-l="옵션">' + esc(o.option_name || '-') + (known ? '' : ' <span class="badge bad" title="공동구매 조건에 없는 옵션이에요">조건에 없음</span>') + '</td>' +
          '<td data-l="수량" class="r num">' + num(o.qty) + '</td>' +
          '<td data-l="금액" class="r num">' + (o.amount === null || o.amount === undefined || o.amount === '' ? '<span class="m-gb-est">공구가 ' + won(orderAmount(c, o)) + '</span>' : won(o.amount)) + '</td>' +
          (isAuto(o) ? '<td data-l="배송 상태"><span class="badge ' + (o.ship_status === 'canceled' ? 'bad' : o.ship_status === 'ready' ? '' : 'ok') + '">' + SHIP[o.ship_status || 'ready'] + '</span>' + (o.tracking_no ? ' <span class="muted small num">' + esc(o.tracking_no) + '</span>' : '') + '</td><td data-l=""><span class="muted small">자동</span></td></tr>'
          : '<td data-l="배송 상태"><select class="input m-gb-mini-sel">' + Object.keys(SHIP).map(function (k) { return '<option value="' + k + '"' + ((o.ship_status || 'ready') === k ? ' selected' : '') + '>' + SHIP[k] + '</option>'; }).join('') + '</select></td>' +
          '<td data-l=""><div class="acts"><button class="btn sm" data-a="e">고치기</button><button class="btn sm ghost bad" data-a="d">' + ico('trash') + '</button></div></td></tr>'));
        if (isAuto(o)) { tb.appendChild(tr); return; }
        tr.querySelector('select').onchange = async function () { var v = this.value; try { await save('orders', { id: o.id, campaign_id: o.campaign_id, order_no: o.order_no, option_name: o.option_name, ship_status: v }); o.ship_status = v; dirty(); toast('배송 상태를 바꿨어요'); } catch (e) { this.value = o.ship_status; } };
        tr.querySelector('[data-a="e"]').onclick = function () { orderForm(c, o, refresh); };
        tr.querySelector('[data-a="d"]').onclick = async function () { if (await ask('주문 줄을 지울까요?', esc(o.order_no) + ' · ' + esc(o.option_name), '지우기')) { await remove('orders', o.id); dirty(); refresh(); } };
        tb.appendChild(tr);
      });
      card.appendChild(pager(list.length, OS, draw));
      box.appendChild(card);
    }
    draw();
  }
  function clear(el) { el.innerHTML = ''; return el; }

  function orderForm(c, o, refresh) {
    o = o || { ordered_at: today(), qty: 1, ship_status: 'ready', market: CH[c.channel] || '' };
    var f = h('<form novalidate><div class="row2"><div class="field"><label>주문번호<span class="req">*</span></label><input class="input" name="order_no"></div><div class="field"><label>주문일</label><input class="input" type="date" name="ordered_at"></div></div>' +
      '<div class="row2"><div class="field"><label>옵션</label><input class="input" name="option_name" list="mGbOpts"><datalist id="mGbOpts">' + (c.items || []).map(function (i) { return '<option value="' + esc(i.option_name) + '">'; }).join('') + '</datalist></div><div class="field"><label>마켓</label><input class="input" name="market"></div></div>' +
      '<div class="row3"><div class="field"><label>수량</label><input class="input" type="number" min="0" name="qty"></div><div class="field"><label>금액 (원)</label><input class="input" type="number" name="amount" placeholder="비우면 공구가로 계산"></div><div class="field"><label>주문자</label><input class="input" name="buyer" maxlength="50"></div></div>' +
      '<div class="row2"><div class="field"><label>배송 상태</label><select class="input" name="ship_status">' + Object.keys(SHIP).map(function (k) { return '<option value="' + k + '">' + SHIP[k] + '</option>'; }).join('') + '</select></div><div class="field"><label>송장번호</label><input class="input" name="tracking_no"></div></div></form>');
    ['order_no', 'ordered_at', 'option_name', 'market', 'qty', 'amount', 'buyer', 'ship_status', 'tracking_no'].forEach(function (k) { f.querySelector('[name="' + k + '"]').value = o[k] == null ? '' : o[k]; });
    modal({ title: o.id ? '주문 고치기' : '주문 입력', body: f, actions: [{ label: '취소' }, { label: '저장', primary: true, onClick: async function (cl) {
      var row = { campaign_id: c.id, order_no: val(f, 'order_no'), ordered_at: val(f, 'ordered_at') || null, option_name: val(f, 'option_name'), market: val(f, 'market'),
        qty: Number(val(f, 'qty')) || 0, amount: nval(f, 'amount'), buyer: val(f, 'buyer') || null, ship_status: val(f, 'ship_status'), tracking_no: val(f, 'tracking_no') || null };
      if (!row.order_no) { toast('주문번호를 넣어 주세요', true); return; }
      if (o.id) row.id = o.id;
      try { if (o.id) await save('orders', row); else await saveMany('orders', [row]); dirty(); cl(); refresh(); } catch (e) { /* save 가 알림 */ }
    } }] });
  }

  // CSV · 엑셀 주문 올리기
  var COLS = {
    order_no: ['주문번호', '주문 번호', '상품주문번호', 'order_no', 'orderno', '주문id'],
    option_name: ['옵션', '옵션명', '옵션정보', '상품옵션', 'option', 'option_name'],
    qty: ['수량', '주문수량', '구매수량', 'qty', 'quantity'],
    amount: ['금액', '결제금액', '주문금액', '최종결제금액', '판매금액', 'amount', 'price'],
    market: ['마켓', '판매처', '쇼핑몰', '채널', 'market'],
    ordered_at: ['주문일', '주문일자', '주문일시', '결제일', 'ordered_at', 'date'],
    buyer: ['주문자', '구매자', '주문자명', 'buyer'],
    ship_status: ['배송상태', '배송 상태', '주문상태', 'ship_status'],
    tracking_no: ['송장번호', '운송장번호', 'tracking_no']
  };
  function parseCSV(text) {
    var rows = [], row = [], cur = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',' || ch === '\t') { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (v) { return String(v).trim() !== ''; }); });
  }
  function toDate(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number' && v > 20000 && v < 80000) { var d = new Date(Math.round((v - 25569) * 864e5)); return d.toISOString().slice(0, 10); }
    var m = String(v).match(/(\d{4})[.\-/년\s]*(\d{1,2})[.\-/월\s]*(\d{1,2})/);
    return m ? m[1] + '-' + pad(Number(m[2])) + '-' + pad(Number(m[3])) : null;
  }
  function toInt(v) { if (v === null || v === undefined || String(v).trim() === '') return null; var n = Number(String(v).replace(/[^0-9.-]/g, '')); return isFinite(n) ? Math.round(n) : null; }
  function toShip(v) {
    v = String(v || '');
    if (/취소|반품|환불|cancel/i.test(v)) return 'canceled';
    if (/완료|delivered/i.test(v)) return 'delivered';
    if (/배송중|발송|출고|shipped/i.test(v)) return 'shipped';
    return 'ready';
  }
  async function importOrders(c, file, refresh) {
    var rows;
    try {
      if (/\.xlsx?$/i.test(file.name)) {
        var X = await xlsx(); var wb = X.read(await file.arrayBuffer(), { type: 'array' });
        rows = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
      } else {
        var buf = await file.arrayBuffer(), text;
        try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { text = new TextDecoder('euc-kr').decode(buf); }
        rows = parseCSV(text.replace(/^﻿/, ''));
      }
    } catch (e) { toast('파일을 읽지 못했어요: ' + e.message, true); return; }
    var hi = rows.findIndex(function (r) { return r.some(function (v) { return COLS.order_no.concat(COLS.option_name).indexOf(norm(v).toLowerCase()) >= 0 || COLS.order_no.indexOf(norm(v)) >= 0; }); });
    if (hi < 0) { toast('머리 줄에서 \'주문번호\' 칸을 찾지 못했어요', true); return; }
    var head = rows[hi].map(function (v) { return norm(v).toLowerCase().replace(/\s/g, ''); });
    var idx = {};
    Object.keys(COLS).forEach(function (k) { idx[k] = head.findIndex(function (hd) { return COLS[k].some(function (n) { return n.toLowerCase().replace(/\s/g, '') === hd; }); }); });
    if (idx.order_no < 0 || idx.qty < 0) { toast('\'주문번호\' · \'수량\' 칸이 있어야 해요', true); return; }
    var out = [], seen = {}, unknown = {};
    rows.slice(hi + 1).forEach(function (r) {
      var no = norm(r[idx.order_no]); if (!no) return;
      var opt = idx.option_name >= 0 ? norm(r[idx.option_name]) : '';
      var key = no + '\u0001' + opt;
      var o = { campaign_id: c.id, order_no: no, option_name: opt, qty: toInt(r[idx.qty]) || 0,
        amount: idx.amount >= 0 ? toInt(r[idx.amount]) : null, market: idx.market >= 0 ? norm(r[idx.market]) : (CH[c.channel] || ''),
        ordered_at: idx.ordered_at >= 0 ? toDate(r[idx.ordered_at]) : null, buyer: idx.buyer >= 0 ? norm(r[idx.buyer]).slice(0, 50) || null : null,
        ship_status: idx.ship_status >= 0 ? toShip(r[idx.ship_status]) : 'ready', tracking_no: idx.tracking_no >= 0 ? norm(r[idx.tracking_no]) || null : null, source: 'upload' };
      if (seen[key]) { seen[key].qty += o.qty; if (o.amount != null) seen[key].amount = (seen[key].amount || 0) + o.amount; return; }
      seen[key] = o; out.push(o);
      if (!(c.items || []).some(function (i) { return norm(i.option_name) === opt; })) unknown[opt || '(옵션 빈칸)'] = 1;
    });
    if (!out.length) { toast('올릴 주문 줄이 없어요', true); return; }
    var exist = {}; ordersOf(c.id).forEach(function (o) { exist[o.order_no + '\u0001' + o.option_name] = o.id; });
    out.forEach(function (o) { var id = exist[o.order_no + '\u0001' + o.option_name]; if (id) o.id = id; });
    var upd = out.filter(function (o) { return o.id; }).length;
    var unk = Object.keys(unknown);
    var ok = await ask('주문 ' + out.length + '줄을 올릴까요?', '새 주문 ' + (out.length - upd) + '줄 · 덮어쓰기 ' + upd + '줄' + (unk.length ? '. 공동구매 조건에 없는 옵션: ' + unk.slice(0, 5).join(', ') + (unk.length > 5 ? ' 외 ' + (unk.length - 5) + '개' : '') + ' (정산 때 공구가가 없어요)' : ''), '올리기');
    if (!ok) return;
    try {
      if (D.demo) { out.forEach(function (o) { if (o.id) { var i = D.orders.findIndex(function (x) { return x.id === o.id; }); D.orders[i] = Object.assign(D.orders[i], o); } }); await saveMany('orders', out.filter(function (o) { return !o.id; })); }
      else await saveMany('orders', out.map(function (o) { var x = Object.assign({}, o); delete x.id; return x; }));
      dirty(); toast('주문 ' + out.length + '줄을 올렸어요'); refresh();
    } catch (e) { /* 알림은 saveMany */ }
  }

  /* ---------- 증정 이벤트 ---------- */
  function campaignEvents(body, c, refresh) {
    var evs = c.events || [], max = c.max_events || 5;
    var bar = h('<div class="toolbar"><span class="muted">이벤트 ' + evs.length + ' / 최대 ' + max + '개</span><span class="m-gb-grow"></span>' +
      '<label class="m-gb-inline">최대 개수 <input class="input m-gb-num" type="number" min="0" max="20" value="' + max + '"></label><button class="btn pri" data-a="add">' + ico('plus') + '이벤트 추가</button></div>');
    bar.querySelector('input').onchange = async function () { var v = Math.max(0, Math.min(20, Number(this.value) || 0)); c.max_events = v; await save('campaigns', { id: c.id, name: c.name, max_events: v }); refresh(); };
    bar.querySelector('[data-a="add"]').onclick = function () { if (evs.length >= max) { toast('이벤트는 최대 ' + max + '개까지예요', true); return; } eventForm(c, null, refresh); };
    body.appendChild(bar);
    body.appendChild(h('<p class="muted small m-gb-help"><b>선착순</b>: 조건(최소 구매 금액 · 대상 옵션)에 맞는 주문 중 주문일 → 주문번호 순으로 앞에서 당첨자 수만큼. <b>추가 증정</b>: 조건 맞는 주문마다 인당 수량만큼 더 드려요. 취소 주문은 빼요.</p>'));
    if (!evs.length) { body.appendChild(h('<div class="card empty"><b>증정 이벤트가 없어요</b>선착순 사은품이나 추가 증정을 걸어 보세요.</div>')); return; }
    var orders = ordersOf(c.id);
    evs.forEach(function (ev, i) {
      var w = C().eventWinners(orders, ev);
      var card = h('<div class="card m-gb-ev-card"><div class="m-gb-ev-h"><div><span class="badge ' + (ev.type === 'first' ? 'hot' : 'pri') + '">' + (ev.type === 'first' ? '선착순' : '추가 증정') + '</span> <b>' + esc(ev.title || '이벤트') + '</b>' +
        '<div class="muted small">' + esc(ev.gift || '사은품') + ' · ' + (ev.type === 'first' ? '당첨 ' + num(ev.winners) + '명 · ' : '') + '최소 ' + won(ev.min_amount || 0) + ' · 대상 ' + esc((ev.target_options || []).join(', ') || '모든 옵션') + ' · 인당 ' + (ev.per_qty || 1) + '개</div></div>' +
        '<div class="acts"><button class="btn sm" data-a="csv">' + ico('download') + '당첨 목록</button><button class="btn sm" data-a="e">고치기</button><button class="btn sm ghost bad" data-a="d">' + ico('trash') + '</button></div></div>' +
        '<div class="m-gb-ev-s"><b class="num">' + w.length + '</b>' + (ev.type === 'first' ? ' / ' + num(ev.winners) + '명 당첨' : '건 해당') + ' · 사은품 ' + num(w.reduce(function (s, x) { return s + x.gift_qty; }, 0)) + '개 필요' +
        (ev.type === 'first' ? '<div class="m-gb-prog"><i style="width:' + Math.min(100, ev.winners ? w.length / ev.winners * 100 : 0).toFixed(1) + '%"></i></div>' : '') + '</div></div>');
      card.querySelector('[data-a="csv"]').onclick = function () { var rows = [['순서', '주문번호', '주문일', '주문자', '주문 금액', '사은품 수량']]; w.forEach(function (x, k) { rows.push([k + 1, x.order_no, x.ordered_at, x.buyer, x.amount, x.gift_qty]); }); csvOut(rows, fileSafe(c.name) + '_' + fileSafe(ev.title) + '_당첨.csv'); };
      card.querySelector('[data-a="e"]').onclick = function () { eventForm(c, i, refresh); };
      card.querySelector('[data-a="d"]').onclick = async function () { if (!(await ask('이벤트를 지울까요?', esc(ev.title || ''), '지우기'))) return; var list = evs.slice(); list.splice(i, 1); await save('campaigns', { id: c.id, name: c.name, events: list }); c.events = list; refresh(); };
      body.appendChild(card);
    });
  }
  function eventForm(c, i, refresh) {
    var ev = i === null ? { type: 'first', winners: 100, min_amount: 0, target_options: [], per_qty: 1 } : Object.assign({}, c.events[i]);
    var opts = (c.items || []).map(function (it) { return it.option_name; }).filter(Boolean);
    var f = h('<form novalidate><div class="row2"><div class="field"><label>종류</label><select class="input" name="type"><option value="first">선착순</option><option value="extra">추가 증정 (조건 맞는 주문마다)</option></select></div><div class="field"><label>이름</label><input class="input" name="title" maxlength="60" placeholder="예: 선착순 100명 미니 파우치"></div></div>' +
      '<div class="row2"><div class="field"><label>사은품</label><input class="input" name="gift" maxlength="60"></div><div class="field m-gb-first"><label>당첨자 수</label><input class="input" type="number" min="1" name="winners"></div></div>' +
      '<div class="row2"><div class="field"><label>최소 구매 금액 (원)</label><input class="input" type="number" min="0" name="min_amount"></div><div class="field"><label>인당 수량</label><input class="input" type="number" min="1" name="per_qty"></div></div>' +
      '<div class="field"><label>대상 옵션 (안 고르면 모든 옵션)</label><div class="m-gb-checks">' + (opts.length ? opts.map(function (o) { return '<label><input type="checkbox" value="' + esc(o) + '"' + ((ev.target_options || []).indexOf(o) >= 0 ? ' checked' : '') + '> ' + esc(o) + '</label>'; }).join('') : '<span class="muted small">공동구매에 옵션을 먼저 넣어 주세요</span>') + '</div></div></form>');
    ['type', 'title', 'gift', 'winners', 'min_amount', 'per_qty'].forEach(function (k) { f.querySelector('[name="' + k + '"]').value = ev[k] == null ? '' : ev[k]; });
    function sync() { f.querySelector('.m-gb-first').hidden = val(f, 'type') !== 'first'; }
    f.onchange = sync; sync();
    modal({ title: i === null ? '증정 이벤트 추가' : '증정 이벤트 고치기', body: f, actions: [{ label: '취소' }, { label: '저장', primary: true, onClick: async function (cl) {
      var n = { type: val(f, 'type'), title: val(f, 'title') || (val(f, 'type') === 'first' ? '선착순 증정' : '추가 증정'), gift: val(f, 'gift'), winners: Number(val(f, 'winners')) || 0,
        min_amount: Number(val(f, 'min_amount')) || 0, per_qty: Math.max(1, Number(val(f, 'per_qty')) || 1),
        target_options: Array.prototype.map.call(f.querySelectorAll('.m-gb-checks input:checked'), function (x) { return x.value; }) };
      if (n.type === 'first' && n.winners < 1) { toast('당첨자 수를 넣어 주세요', true); return; }
      var list = (c.events || []).slice(); if (i === null) list.push(n); else list[i] = n;
      try { await save('campaigns', { id: c.id, name: c.name, events: list }); c.events = list; cl(); refresh(); } catch (e) { /* 알림 */ }
    } }] });
  }

  function campaignSettles(body, c) {
    var list = D.settlements.filter(function (s) { return s.campaign_id === c.id; });
    var bar = h('<div class="toolbar"><span class="m-gb-grow"></span><button class="btn pri">' + ico('plus') + '정산서 만들기</button></div>');
    bar.querySelector('button').onclick = function () { O.go('settle/new?c=' + c.id); };
    body.appendChild(bar);
    body.appendChild(settleTable(list, true));
  }

  /* ================================================================
   * 2) 샘플
   * ================================================================ */
  var SS = { q: '', ship: 'all', dec: 'all', page: 1, size: 50 };
  function renderSamples(el) {
    loading(el);
    load().then(function () { drawSamples(el); });
  }
  function drawSamples(el) {
    demoBanner();
    var all = D.samples.slice().sort(function (a, b) { return String(b.created_at || '').localeCompare(String(a.created_at || '')); });
    el.innerHTML = '';
    el.appendChild(h('<div class="head"><div><h1>샘플 ' + demoTag() + '</h1><p>셀러에게 보낸 샘플의 배송 상태와 공동구매 진행 여부를 기록해요.</p></div>' +
      '<div class="acts"><button class="btn" data-a="csv">' + ico('download') + 'CSV 받기</button><button class="btn pri" data-a="new">' + ico('plus') + '샘플 등록</button></div></div>'));
    var cnt = { ready: 0, sent: 0, arrived: 0, review: 0, go: 0, no: 0 };
    all.forEach(function (s) { cnt[s.ship_status || 'ready']++; cnt[s.decision || 'review']++; });
    el.appendChild(h('<div class="kpis">' + kpi('보낼 샘플', cnt.ready, '건', '아직 발송 전') + kpi('배송 중', cnt.sent, '건', '') + kpi('검토 중', cnt.review, '건', '도착 뒤 셀러 답 기다림') + kpi('공구 진행', cnt.go, '건', '샘플 → 공동구매') + '</div>'));
    var tb = h('<div class="toolbar"></div>');
    tb.appendChild(chips([['all', '배송 전체']].concat(Object.keys(S_SHIP).map(function (k) { return [k, S_SHIP[k], cnt[k]]; })), SS.ship, function (v) { SS.ship = v; SS.page = 1; drawSamples(el); }));
    tb.appendChild(chips([['all', '진행 전체']].concat(Object.keys(DEC).map(function (k) { return [k, DEC[k], cnt[k]]; })), SS.dec, function (v) { SS.dec = v; SS.page = 1; drawSamples(el); }));
    el.appendChild(tb);
    var box = h('<div></div>'); el.appendChild(box);
    topSearch(SS, '상품명 · 셀러명 · 송장 검색', function () { draw(); });
    function filtered() {
      var q = norm(SS.q).toLowerCase();
      return all.filter(function (s) {
        if (SS.ship !== 'all' && (s.ship_status || 'ready') !== SS.ship) return false;
        if (SS.dec !== 'all' && (s.decision || 'review') !== SS.dec) return false;
        return !q || [s.product_name, s.option_name, s.seller_name, s.tracking_no, s.manager, s.memo].join(' ').toLowerCase().indexOf(q) >= 0;
      });
    }
    el.querySelector('[data-a="new"]').onclick = function () { sampleForm(null, function () { drawSamples(el); }); };
    el.querySelector('[data-a="csv"]').onclick = function () {
      var rows = [['등록일', '셀러', '상품', '옵션', '수량', '보낸 날', '송장번호', '배송 상태', '공구 진행', '담당자', '메모']];
      filtered().forEach(function (s) { rows.push([String(s.created_at || '').slice(0, 10), s.seller_name, s.product_name, s.option_name, s.qty, s.sent_at, s.tracking_no, S_SHIP[s.ship_status], DEC[s.decision], s.manager, s.memo]); });
      csvOut(rows, '샘플_' + today() + '.csv');
    };
    function draw() {
      box.innerHTML = '';
      var list = filtered();
      if (!list.length) { box.appendChild(h('<div class="card empty"><b>샘플 기록이 없어요</b>' + (all.length ? '검색 · 필터를 바꿔 보세요.' : '\'샘플 등록\'으로 보낸 샘플을 기록해 보세요.') + '</div>')); return; }
      var card = h('<div class="card"><div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>상품</th><th>셀러</th><th>보낸 날</th><th>송장번호</th><th>배송 상태</th><th>공구 진행</th><th>담당자</th><th>등록일</th><th></th></tr></thead><tbody></tbody></table></div></div>');
      var tbody = card.querySelector('tbody');
      list.slice((SS.page - 1) * SS.size, SS.page * SS.size).forEach(function (s) {
        var tr = h('<tr><td class="first"><div class="stack"><b>' + esc(s.product_name || '-') + '</b><small>' + esc((s.option_name || '') + (s.qty > 1 ? ' · ' + s.qty + '개' : '')) + (s.memo ? ' · ' + esc(s.memo) : '') + '</small></div></td>' +
          '<td data-l="셀러">' + esc(s.seller_name || '-') + '</td><td data-l="보낸 날" class="nowrap">' + sdate(s.sent_at) + '</td><td data-l="송장번호" class="num">' + esc(s.tracking_no || '-') + '</td>' +
          '<td data-l="배송 상태">' + quickSel(S_SHIP, s.ship_status || 'ready', 'ship_status') + '</td><td data-l="공구 진행">' + quickSel(DEC, s.decision || 'review', 'decision') + '</td>' +
          '<td data-l="담당자">' + esc(s.manager || '-') + '</td><td data-l="등록일" class="nowrap">' + sdate(s.created_at) + '</td>' +
          '<td data-l=""><div class="acts"><button class="btn sm" data-a="e">고치기</button><button class="btn sm ghost bad" data-a="d">' + ico('trash') + '</button></div></td></tr>');
        tr.querySelectorAll('select[data-k]').forEach(function (sl) {
          sl.onchange = async function () { var patch = { id: s.id }; patch[sl.dataset.k] = sl.value; if (sl.dataset.k === 'ship_status' && sl.value === 'sent' && !s.sent_at) patch.sent_at = today(); try { Object.assign(s, await save('samples', patch)); drawSamples(el); } catch (e) { sl.value = s[sl.dataset.k]; } };
        });
        tr.querySelector('[data-a="e"]').onclick = function () { sampleForm(s, function () { drawSamples(el); }); };
        tr.querySelector('[data-a="d"]').onclick = async function () { if (await ask('샘플 기록을 지울까요?', esc(s.product_name || ''), '지우기')) { await remove('samples', s.id, true); drawSamples(el); } };
        tbody.appendChild(tr);
      });
      card.appendChild(pager(list.length, SS, draw));
      box.appendChild(card);
    }
    draw();
  }
  function quickSel(map, cur, key) {
    return '<select class="input m-gb-mini-sel t-' + esc(cur) + '" data-k="' + key + '">' + Object.keys(map).map(function (k) { return '<option value="' + k + '"' + (k === cur ? ' selected' : '') + '>' + map[k] + '</option>'; }).join('') + '</select>';
  }
  function sampleForm(s, done) {
    s = s || { qty: 1, ship_status: 'ready', decision: 'review', sent_at: today() };
    var f = h('<form novalidate><div class="row2"><div class="field"><label>셀러<span class="req">*</span></label><input class="input" name="seller_name" list="mGbSellers2" maxlength="100"><datalist id="mGbSellers2">' + sellerOptions() + '</datalist></div>' +
      '<div class="field"><label>상품<span class="req">*</span></label><input class="input" name="product_name" list="mGbProds" maxlength="200"><datalist id="mGbProds">' + D.products.map(function (p) { return '<option value="' + esc(p.name) + '">'; }).join('') + '</datalist></div></div>' +
      '<div class="row3"><div class="field"><label>옵션</label><input class="input" name="option_name" maxlength="200"></div><div class="field"><label>수량</label><input class="input" type="number" min="1" name="qty"></div><div class="field"><label>보낸 날</label><input class="input" type="date" name="sent_at"></div></div>' +
      '<div class="row3"><div class="field"><label>송장번호</label><input class="input" name="tracking_no" maxlength="60"></div><div class="field"><label>배송 상태</label><select class="input" name="ship_status">' + Object.keys(S_SHIP).map(function (k) { return '<option value="' + k + '">' + S_SHIP[k] + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>공구 진행 여부</label><select class="input" name="decision">' + Object.keys(DEC).map(function (k) { return '<option value="' + k + '">' + DEC[k] + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="row2"><div class="field"><label>담당자</label><input class="input" name="manager" maxlength="50"></div><div class="field"><label>이어진 공동구매</label><select class="input" name="campaign_id"><option value="">없음</option>' + D.campaigns.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="field"><label>메모</label><textarea class="input" name="memo" maxlength="1000"></textarea></div></form>');
    ['seller_name', 'product_name', 'option_name', 'qty', 'sent_at', 'tracking_no', 'ship_status', 'decision', 'manager', 'campaign_id', 'memo'].forEach(function (k) { f.querySelector('[name="' + k + '"]').value = s[k] == null ? '' : s[k]; });
    modal({ title: s.id ? '샘플 고치기' : '샘플 등록', body: f, actions: [{ label: '취소' }, { label: '저장', primary: true, onClick: async function (cl) {
      var row = { seller_name: val(f, 'seller_name'), product_name: val(f, 'product_name'), option_name: val(f, 'option_name') || null, qty: Number(val(f, 'qty')) || 1, sent_at: val(f, 'sent_at') || null,
        tracking_no: val(f, 'tracking_no') || null, ship_status: val(f, 'ship_status'), decision: val(f, 'decision'), manager: val(f, 'manager') || null, campaign_id: val(f, 'campaign_id') || null, memo: val(f, 'memo') || null };
      if (!row.seller_name || !row.product_name) { toast('셀러와 상품을 넣어 주세요', true); return; }
      row.seller_id = sellerIdByName(row.seller_name) || s.seller_id || null;
      var p = D.products.find(function (x) { return x.name === row.product_name; }); row.product_id = p && !D.demo ? p.id : (s.product_id || null);
      if (s.id) row.id = s.id;
      try { await save('samples', row); cl(); done(); } catch (e) { /* 알림 */ }
    } }] });
  }

  /* ================================================================
   * 3) 정산 (달력 · 정산서 · 정산 내역 · 지급)
   * ================================================================ */
  var TS = { q: '', st: 'all', page: 1, size: 50, month: today().slice(0, 7) };
  function renderSettle(el, params) {
    loading(el);
    Promise.all([load(), calcReady]).then(function () {
      var p1 = params && params.path && params.path[1];
      var q = (params && params.query) || {};
      if (p1 === 'new') return settleEditor(el, null, q.c);
      if (p1 && ['calendar', 'list', 'history', 'pay'].indexOf(p1) < 0) return settleEditor(el, p1);
      settleHome(el, p1 || 'list');
    });
  }
  function settleHome(el, tab) {
    demoBanner();
    el.innerHTML = '';
    var due = D.settlements.filter(function (s) { return s.status !== 'paid' && s.status !== 'draft'; });
    var payOut = due.filter(function (s) { return s.final_dir === 'pay'; }).reduce(function (a, s) { return a + (Number(s.final_amount) || 0); }, 0);
    var payIn = due.filter(function (s) { return s.final_dir === 'receive'; }).reduce(function (a, s) { return a + (Number(s.final_amount) || 0); }, 0);
    el.appendChild(h('<div class="head"><div><h1>정산 ' + demoTag() + '</h1><p>공동구매를 골라 정산서를 만들고, 받는 분에게 링크로 보내고, 지급까지 챙겨요.</p></div>' +
      '<div class="acts"><button class="btn" data-a="help">' + ico('info') + '계산 규칙</button><button class="btn pri" data-a="new">' + ico('plus') + '정산서 만들기</button></div></div>'));
    el.querySelector('[data-a="new"]').onclick = function () { O.go('settle/new'); };
    el.querySelector('[data-a="help"]').onclick = rulesModal;
    el.appendChild(h('<div class="kpis">' + kpi('작성 중', D.settlements.filter(function (s) { return s.status === 'draft'; }).length, '건', '확정 전') +
      kpi('지급 예정', num(payOut), '원', '확정 · 보냄, 아직 안 준 돈') + kpi('받을 돈', num(payIn), '원', '셀러몰 공동구매 입금 예정') +
      kpi('이번 달 지급 완료', num(D.settlements.filter(function (s) { return s.status === 'paid' && String(s.paid_at || '').slice(0, 7) === today().slice(0, 7); }).reduce(function (a, s) { return a + (Number(s.final_amount) || 0); }, 0)), '원', '') + '</div>'));
    var tabs = h('<div class="tabs"></div>');
    [['calendar', '정산 달력'], ['list', '정산서'], ['history', '정산 내역'], ['pay', '지급']].forEach(function (t) {
      var n = t[0] === 'pay' ? due.length : 0;
      tabs.appendChild(h('<a class="tab' + (t[0] === tab ? ' on' : '') + '" href="#/settle/' + t[0] + '">' + t[1] + (n ? '<span class="cnt">' + n + '</span>' : '') + '</a>'));
    });
    el.appendChild(tabs);
    var body = h('<div></div>'); el.appendChild(body);
    if (tab === 'calendar') {
      var evs = [];
      D.settlements.forEach(function (s) {
        if (s.base_date) evs.push({ id: s.id, from: s.base_date, to: s.base_date, label: '기준 · ' + (s.recipient_name || s.title), tone: 'base' });
        if (s.pay_due_date) evs.push({ id: s.id, from: s.pay_due_date, to: s.pay_due_date, label: (s.final_dir === 'receive' ? '입금 · ' : '지급 · ') + (s.recipient_name || s.title) + ' ' + won(s.final_amount), tone: s.status === 'paid' ? 'paid' : 'due' });
      });
      body.appendChild(h('<div class="m-gb-legend"><span class="t-base">정산 기준일</span><span class="t-due">지급 · 입금 예정일</span><span class="t-paid">지급 완료</span></div>'));
      body.appendChild(calendar(TS, evs, function (id) { O.go('settle/' + id); }, function () { settleHome(el, tab); }));
      return;
    }
    if (tab === 'pay') return payTab(body, el);
    var list = D.settlements.slice();
    if (tab === 'history') list = list.filter(function (s) { return s.status !== 'draft'; });
    var tb = h('<div class="toolbar"></div>');
    var stOpts = tab === 'history' ? ['confirmed', 'sent', 'paid'] : Object.keys(SET_ST);
    tb.appendChild(chips([['all', '전체', list.length]].concat(stOpts.map(function (k) { return [k, SET_ST[k], list.filter(function (s) { return s.status === k; }).length]; })), TS.st, function (v) { TS.st = v; TS.page = 1; settleHome(el, tab); }));
    tb.appendChild(h('<span class="m-gb-grow"></span>'));
    var dl = h('<button class="btn">' + ico('download') + 'CSV</button>');
    dl.onclick = function () {
      var rows = [['정산서명', '받는 분', '공동구매', '정산 기간', '기준일', '지급 예정일', '방향', '최종 정산 금액', 'VAT', '세금계산서', '상태', '지급일']];
      filt().forEach(function (s) { var c = campaignById(s.campaign_id) || {}; rows.push([s.title, s.recipient_name, c.name, (s.period_from || '') + ' ~ ' + (s.period_to || ''), s.base_date, s.pay_due_date, s.final_dir === 'receive' ? '받을 돈' : '줄 돈', s.final_amount, s.vat_included ? '포함' : '별도', TAX[s.tax_invoice], SET_ST[s.status], String(s.paid_at || '').slice(0, 10)]); });
      csvOut(rows, (tab === 'history' ? '정산_내역_' : '정산서_') + today() + '.csv');
    };
    tb.appendChild(dl);
    body.appendChild(tb);
    var box = h('<div></div>'); body.appendChild(box);
    topSearch(TS, '정산서명 · 받는 분 · 공동구매 검색', function () { draw(); });
    function filt() {
      var q = norm(TS.q).toLowerCase();
      return list.filter(function (s) {
        if (TS.st !== 'all' && s.status !== TS.st) return false;
        var c = campaignById(s.campaign_id) || {};
        return !q || [s.title, s.recipient_name, c.name, c.seller_name].join(' ').toLowerCase().indexOf(q) >= 0;
      }).sort(function (a, b) { return String(b.base_date || b.created_at || '').localeCompare(String(a.base_date || a.created_at || '')); });
    }
    function draw() { box.innerHTML = ''; var l = filt(); var t = settleTable(l.slice((TS.page - 1) * TS.size, TS.page * TS.size)); t.appendChild(pager(l.length, TS, draw)); box.appendChild(t); }
    draw();
  }
  function settleTable(list, compact) {
    var card = h('<div class="card"><div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>정산서명</th><th>받는 분</th><th>정산 기간</th><th>기준일</th><th class="r">최종 정산 금액</th><th>상태</th><th>링크</th></tr></thead><tbody></tbody></table></div></div>');
    var tb = card.querySelector('tbody');
    if (!list.length) tb.appendChild(h('<tr><td colspan="7"><div class="empty"><b>정산서가 없어요</b>' + (compact ? '' : '\'정산서 만들기\'로 공동구매를 골라 만들어 보세요.') + '</div></td></tr>'));
    list.forEach(function (s) {
      var c = campaignById(s.campaign_id) || {};
      var live = s.token && (!s.token_expires_at || s.token_expires_at > new Date().toISOString());
      var tr = h('<tr class="m-gb-click"><td class="first"><div class="stack"><b>' + esc(s.title) + '</b><small>' + esc(c.name || '공동구매 없음') + '</small></div></td>' +
        '<td data-l="받는 분">' + esc(s.recipient_name || '-') + ' <span class="muted small">' + esc(PARTY[s.party] || '') + '</span></td>' +
        '<td data-l="정산 기간" class="nowrap">' + sdate(s.period_from) + ' ~ ' + sdate(s.period_to) + '</td><td data-l="기준일" class="nowrap">' + sdate(s.base_date) + '</td>' +
        '<td data-l="최종 정산 금액" class="r num"><div><b>' + won(s.final_amount) + '</b><div class="muted small">' + (s.final_dir === 'receive' ? '받을 돈' : '줄 돈') + ' · VAT ' + (s.vat_included ? '포함' : '별도') + '</div></div></td>' +
        '<td data-l="상태"><span class="badge ' + SET_ST_B[s.status] + '">' + SET_ST[s.status] + '</span></td>' +
        '<td data-l="링크">' + (live ? '<span class="badge ok">열림</span>' + (s.viewed_at ? ' <span class="muted small">열어 봄</span>' : '') : '<span class="muted small">없음</span>') + '</td></tr>');
      tr.onclick = function () { O.go('settle/' + s.id); };
      tb.appendChild(tr);
    });
    return card;
  }
  function payTab(body, el) {
    var due = D.settlements.filter(function (s) { return s.status === 'confirmed' || s.status === 'sent'; });
    var done = D.settlements.filter(function (s) { return s.status === 'paid'; }).sort(function (a, b) { return String(b.paid_at || '').localeCompare(String(a.paid_at || '')); }).slice(0, 30);
    function block(title, items, dir) {
      var sum = items.reduce(function (a, s) { return a + (Number(s.final_amount) || 0); }, 0);
      var card = h('<div class="card m-gb-pay"><div class="m-gb-pay-h"><b>' + title + '</b><span class="num">' + items.length + '건 · ' + won(sum) + '</span></div><div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>받는 분</th><th>정산서</th><th>지급 예정일</th><th class="r">금액</th><th>세금계산서</th><th></th></tr></thead><tbody></tbody></table></div></div>');
      var tb = card.querySelector('tbody');
      if (!items.length) tb.appendChild(h('<tr><td colspan="6" class="empty">' + (dir === 'pay' ? '줄 돈이 없어요' : '받을 돈이 없어요') + '</td></tr>'));
      items.sort(function (a, b) { return String(a.pay_due_date || '9').localeCompare(String(b.pay_due_date || '9')); }).forEach(function (s) {
        var late = s.pay_due_date && s.pay_due_date < today();
        var tr = h('<tr><td class="first"><div class="stack"><b>' + esc(s.recipient_name || '-') + '</b><small>' + esc(PARTY[s.party] || '') + '</small></div></td><td data-l="정산서"><a href="#/settle/' + esc(s.id) + '">' + esc(s.title) + '</a></td>' +
          '<td data-l="지급 예정일" class="nowrap">' + sdate(s.pay_due_date) + (late ? ' <span class="badge bad">지남</span>' : '') + '</td><td data-l="금액" class="r num"><b>' + won(s.final_amount) + '</b></td>' +
          '<td data-l="세금계산서"><span class="badge ' + (s.tax_invoice === 'todo' ? 'warn' : s.tax_invoice === 'issued' ? 'ok' : '') + '">' + TAX[s.tax_invoice || 'none'] + '</span></td>' +
          '<td data-l=""><div class="acts"><button class="btn sm pri">' + (dir === 'pay' ? '지급 완료' : '입금 확인') + '</button></div></td></tr>');
        tr.querySelector('button').onclick = async function () {
          if (!(await ask((dir === 'pay' ? '지급 완료로 바꿀까요?' : '입금 확인으로 바꿀까요?'), esc(s.recipient_name || '') + ' · ' + won(s.final_amount) + '. 실제로 ' + (dir === 'pay' ? '보낸' : '들어온') + ' 것을 통장에서 확인한 뒤 눌러 주세요.', '바꾸기'))) return;
          await save('settlements', { id: s.id, title: s.title, status: 'paid', paid_at: new Date().toISOString() }); settleHome(el, 'pay');
        };
        tb.appendChild(tr);
      });
      return card;
    }
    body.appendChild(block('줄 돈 (셀러 · 공급사에게 지급)', due.filter(function (s) { return s.final_dir !== 'receive'; }), 'pay'));
    body.appendChild(block('받을 돈 (셀러몰 공동구매 입금)', due.filter(function (s) { return s.final_dir === 'receive'; }), 'receive'));
    var hist = h('<details class="card m-gb-pad m-gb-done"><summary>최근 지급 완료 ' + done.length + '건</summary></details>');
    done.forEach(function (s) { hist.appendChild(h('<div class="m-gb-done-r"><span>' + sdate(s.paid_at) + '</span><a href="#/settle/' + esc(s.id) + '">' + esc(s.recipient_name || s.title) + '</a><b class="num">' + won(s.final_amount) + '</b></div>')); });
    body.appendChild(hist);
  }
  function rulesModal() {
    modal({ title: '정산 계산 규칙', body: '<ol class="m-gb-rules">' + C().RULES.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ol>' +
      '<div class="kv"><div>판매 수수료</div><div>매출 × 셀러 수수료 %</div><div>공급가</div><div>공급사 수수료 % 방식: 매출 − 매출 × 공급사 수수료 %<br>매입가 방식: 판매수량 × 매입가</div>' +
      '<div>결제 수수료</div><div>매출 × 결제 수수료 %. 부담하는 쪽 금액에서 빼요</div>' +
      '<div>셀러 최종 (자사몰)</div><div>판매 수수료 − (셀러 부담이면 결제 수수료) → 우리가 셀러에게 줄 돈</div>' +
      '<div>셀러 최종 (셀러몰)</div><div>(매출 − 결제 수수료) − 셀러 몫 → 셀러가 우리에게 보낼 돈</div>' +
      '<div>공급사 최종</div><div>공급가 − (공급사 부담이면 결제 수수료) → 우리가 공급사에게 줄 돈</div></div>', actions: [{ label: '닫기', primary: true }] });
  }

  /* ---------- 정산서 만들기 · 보기 ---------- */
  function settleEditor(el, id, campaignId) {
    demoBanner();
    var s0 = id ? D.settlements.find(function (x) { return x.id === id; }) : null;
    if (id && !s0) { el.innerHTML = '<div class="card empty"><b>정산서를 찾지 못했어요</b><a href="#/settle/list">정산서 목록</a></div>'; return; }
    var d = s0 ? JSON.parse(JSON.stringify(s0)) : { status: 'draft', party: 'seller', vat_included: true, tax_invoice: 'none', base_date: today(), campaign_id: campaignId || '' };
    var locked = d.status !== 'draft';
    function camp() { return campaignById(d.campaign_id); }
    function applyCampaign() {
      var c = camp(); if (!c) return;
      d.config = cfgOf(c);
      d.period_from = d.period_from || c.start_date; d.period_to = d.period_to || c.end_date;
      d.recipient_name = d.party === 'supplier' ? (c.supplier_name || '') : (c.seller_name || '');
      d.title = c.name + ' 정산서' + (d.party === 'supplier' ? ' (공급사)' : '');
      if (!d.pay_due_date && d.base_date) d.pay_due_date = addDays(d.base_date, 7);
    }
    if (!s0 && d.campaign_id) applyCampaign();
    function compute() {
      var c = camp();
      if (!c || !d.config) { d.lines = []; d.totals = C().sumLines([]); d.final_dir = 'pay'; d.final_amount = 0; return; }
      var r = C().buildLines(ordersOf(c.id), Object.assign({}, d.config, { from: d.period_from, to: d.period_to }));
      d.lines = r.lines; d.totals = r.totals;
      var f = C().finalFor(d.party, d.config.channel, r.totals);
      d.final_dir = f.dir; d.final_amount = f.amount;
    }
    if (!locked) compute();
    draw();

    function draw() {
      el.innerHTML = '';
      var c = camp();
      el.appendChild(h('<a class="back" href="#/settle/list">' + ico('chev') + '정산서 목록</a>'));
      var head = h('<div class="head"><div><h1>' + esc(d.title || '새 정산서') + ' ' + demoTag() + ' <span class="badge ' + SET_ST_B[d.status] + '">' + SET_ST[d.status] + '</span></h1><p>' +
        (locked ? '확정된 정산서는 숫자가 고정돼요. 고치려면 \'작성 중으로 되돌리기\'를 눌러 주세요.' : '공동구매를 고르면 올린 주문으로 바로 계산돼요. 확정하면 숫자가 고정되고 받는 분 링크를 만들 수 있어요.') + '</p></div><div class="acts"></div></div>');
      var acts = head.querySelector('.acts');
      function btn(label, cls, fn, icn) { var b = h('<button class="btn ' + (cls || '') + '">' + (icn ? ico(icn) : '') + esc(label) + '</button>'); b.onclick = fn; acts.appendChild(b); return b; }
      btn('엑셀 받기', '', exportXlsx, 'download');
      if (!locked) { btn('저장', '', function () { persist('draft'); }); btn('확정', 'pri', confirmIt); }
      else {
        btn('작성 중으로 되돌리기', '', unlock);
        btn(d.token ? '받는 분 링크' : '받는 분 링크 만들기', 'pri', linkModal, 'link');
        if (d.status !== 'paid') btn(d.final_dir === 'receive' ? '입금 확인' : '지급 완료', '', markPaid);
      }
      if (d.id) { var del = btn('', 'ghost bad', delIt, 'trash'); del.title = '지우기'; }
      el.appendChild(head);

      var grid = h('<div class="m-gb-set"></div>');
      var form = h('<div class="card m-gb-pad m-gb-set-f"><h3 class="m-gb-h3">기본 정보</h3>' +
        '<div class="field"><label>공동구매<span class="req">*</span></label><select class="input" name="campaign_id"' + (locked ? ' disabled' : '') + '><option value="">고르기…</option>' + D.campaigns.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.name + (x.seller_name ? ' · ' + x.seller_name : '')) + '</option>'; }).join('') + '</select></div>' +
        '<div class="row2"><div class="field"><label>받는 분</label><select class="input" name="party"' + (locked ? ' disabled' : '') + '><option value="seller">셀러</option><option value="supplier">공급사</option></select></div><div class="field"><label>받는 분 이름</label><input class="input" name="recipient_name" maxlength="100"' + (locked ? ' disabled' : '') + '></div></div>' +
        '<div class="field"><label>정산서명<span class="req">*</span></label><input class="input" name="title" maxlength="120"' + (locked ? ' disabled' : '') + '></div>' +
        '<div class="row2"><div class="field"><label>정산 시작</label><input class="input" type="date" name="period_from"' + (locked ? ' disabled' : '') + '></div><div class="field"><label>정산 끝</label><input class="input" type="date" name="period_to"' + (locked ? ' disabled' : '') + '></div></div>' +
        '<div class="row2"><div class="field"><label>정산 기준일</label><input class="input" type="date" name="base_date"' + (locked ? ' disabled' : '') + '></div><div class="field"><label>지급 예정일</label><input class="input" type="date" name="pay_due_date"></div></div>' +
        '<h3 class="m-gb-h3">계산 조건 <span class="muted small">공동구매 조건을 가져와요 · 여기서 바꾸면 이 정산서에만</span></h3>' +
        '<div class="row2"><div class="field"><label>판매 채널</label><select class="input" name="channel"' + (locked ? ' disabled' : '') + '><option value="own">자사몰</option><option value="seller">셀러몰</option></select></div>' +
        '<div class="field"><label>셀러 수수료 %</label><input class="input" type="number" step="0.01" min="0" max="100" name="seller_rate"' + (locked ? ' disabled' : '') + '></div></div>' +
        '<div class="row2"><div class="field"><label>공급사 정산</label><select class="input" name="supplier_mode"' + (locked ? ' disabled' : '') + '><option value="rate">공급사 수수료 %</option><option value="cost">매입가</option></select></div>' +
        '<div class="field"><label>공급사 수수료 %</label><input class="input" type="number" step="0.01" min="0" max="100" name="supplier_rate"' + (locked ? ' disabled' : '') + '></div></div>' +
        '<div class="row2"><div class="field"><label>결제 수수료 %</label><input class="input" type="number" step="0.01" min="0" max="100" name="pay_fee_rate"' + (locked ? ' disabled' : '') + '></div>' +
        '<div class="field"><label>결제 수수료 부담</label><select class="input" name="pay_fee_bearer"' + (locked ? ' disabled' : '') + '><option value="company">브라이트비드</option><option value="seller">셀러</option><option value="supplier">공급사</option></select></div></div>' +
        '<div class="row2"><div class="field"><label>금액 VAT</label><select class="input" name="vat_included"' + (locked ? ' disabled' : '') + '><option value="1">VAT 포함</option><option value="0">VAT 별도 (10% 더함)</option></select></div>' +
        '<div class="field"><label>세금계산서</label><select class="input" name="tax_invoice"><option value="none">발행 안 함</option><option value="todo">발행 예정</option><option value="issued">발행 완료</option></select></div></div>' +
        '<div class="field"><label>메모 (받는 분에게 안 보여요)</label><textarea class="input" name="memo" maxlength="2000"></textarea></div></div>');
      var cf = d.config || {};
      var vals = { campaign_id: d.campaign_id || '', party: d.party, recipient_name: d.recipient_name, title: d.title, period_from: d.period_from, period_to: d.period_to, base_date: d.base_date, pay_due_date: d.pay_due_date,
        channel: cf.channel || 'own', seller_rate: cf.seller_rate_mode === 'option' ? '' : cf.seller_rate, supplier_mode: cf.supplier_mode || 'rate', supplier_rate: cf.supplier_rate_mode === 'option' ? '' : cf.supplier_rate,
        pay_fee_rate: cf.pay_fee_rate, pay_fee_bearer: cf.pay_fee_bearer || 'company', vat_included: d.vat_included ? '1' : '0', tax_invoice: d.tax_invoice || 'none', memo: d.memo };
      Object.keys(vals).forEach(function (k) { var i = form.querySelector('[name="' + k + '"]'); if (i) i.value = vals[k] == null ? '' : vals[k]; });
      if (cf.seller_rate_mode === 'option') { var si = form.querySelector('[name="seller_rate"]'); si.disabled = true; si.placeholder = '옵션별 (공동구매에서 고침)'; }
      if (cf.supplier_rate_mode === 'option' || cf.supplier_mode === 'cost') { var pi = form.querySelector('[name="supplier_rate"]'); pi.disabled = true; pi.placeholder = cf.supplier_mode === 'cost' ? '매입가 사용' : '옵션별 (공동구매에서 고침)'; }
      form.addEventListener('change', function (e) {
        var n = e.target.name, v = e.target.value;
        if (n === 'campaign_id') { d.campaign_id = v; d.period_from = null; d.period_to = null; applyCampaign(); compute(); draw(); return; }
        if (n === 'party') { d.party = v; var c2 = camp(); if (c2) { d.recipient_name = v === 'supplier' ? c2.supplier_name : c2.seller_name; d.title = c2.name + ' 정산서' + (v === 'supplier' ? ' (공급사)' : ''); } compute(); draw(); return; }
        if (['recipient_name', 'title', 'period_from', 'period_to', 'base_date', 'pay_due_date', 'memo', 'tax_invoice'].indexOf(n) >= 0) d[n] = v || null;
        if (n === 'vat_included') d.vat_included = v === '1';
        if (d.config && ['channel', 'supplier_mode', 'pay_fee_bearer'].indexOf(n) >= 0) d.config[n] = v;
        if (d.config && ['seller_rate', 'supplier_rate', 'pay_fee_rate'].indexOf(n) >= 0) d.config[n] = v === '' ? null : Number(v);
        if (n === 'supplier_mode' || n === 'base_date') { if (n === 'base_date' && !d.pay_due_date && v) d.pay_due_date = addDays(v, 7); }
        if (!locked) compute();
        if (['period_from', 'period_to', 'channel', 'seller_rate', 'supplier_rate', 'supplier_mode', 'pay_fee_rate', 'pay_fee_bearer', 'vat_included', 'party'].indexOf(n) >= 0 || n === 'base_date') draw();
      });
      grid.appendChild(form);
      grid.appendChild(summaryCard());
      el.appendChild(grid);
      el.appendChild(linesCard(c));
    }
    function summaryCard() {
      var t = d.totals || {}, cf = d.config || {};
      var v = C().withVat(d.final_amount || 0, d.vat_included);
      var dirTxt = d.final_dir === 'receive' ? (d.recipient_name || '셀러') + ' → 브라이트비드 입금' : '브라이트비드 → ' + (d.recipient_name || PARTY[d.party]) + ' 지급';
      var rows = [['판매수량', num(t.qty) + '개'], ['매출', won(t.sales)]];
      if (d.party === 'supplier') { rows.push(['공급사 수수료', '− ' + won(t.supplier_fee)]); rows.push(['공급가', won(t.purchase)]); if (cf.pay_fee_bearer === 'supplier') rows.push(['결제 수수료 (공급사 부담)', '− ' + won(t.pay_fee)]); }
      else if (cf.channel === 'seller') { rows.push(['결제 수수료', '− ' + won(t.pay_fee)]); rows.push(['셀러 몫 (판매 수수료' + (cf.pay_fee_bearer === 'seller' ? ' − 결제 수수료' : '') + ')', '− ' + won(t.seller_pay)]); }
      else { rows.push(['판매 수수료', won(t.seller_fee)]); if (cf.pay_fee_bearer === 'seller') rows.push(['결제 수수료 (셀러 부담)', '− ' + won(t.pay_fee)]); }
      var card = h('<div class="card m-gb-pad m-gb-sum"><h3 class="m-gb-h3">최종 정산 금액</h3><div class="m-gb-final"><small>' + esc(dirTxt) + '</small><b class="num">' + won(v.total) + '</b></div>' +
        '<div class="m-gb-sum-rows">' + rows.map(function (r) { return '<div><span>' + esc(r[0]) + '</span><b class="num">' + esc(r[1]) + '</b></div>'; }).join('') + '</div>' +
        '<div class="m-gb-vat">' + (d.vat_included ? 'VAT 포함 · 공급가액 ' + won(v.supply) + ' + 부가세 ' + won(v.vat) : 'VAT 별도 · 정산 ' + won(v.supply) + ' + 부가세 ' + won(v.vat) + ' = ' + won(v.total)) + '</div>' +
        (t.est ? '<div class="m-gb-warn">' + ico('alert') + '금액이 빈 주문이 있어 그 줄은 수량 × 공구가로 계산했어요. 마켓 정산 금액과 다르면 주문 금액을 넣어 주세요.</div>' : '') +
        (t.unmatched ? '<div class="m-gb-warn">' + ico('alert') + '공동구매 조건에 없는 옵션 ' + t.unmatched + '줄 — 공구가 · 매입가 · 옵션별 수수료가 0 으로 계산돼요.</div>' : '') +
        '<div class="muted small m-gb-internal">' + (d.party === 'seller' ? '내부 참고: 공급가 ' + won(t.purchase) + ' · ' : '') + '브라이트비드 남는 돈 ' + won(t.company_net) + ' (받는 분에게 안 보여요)</div>' +
        '<button class="btn sm ghost" type="button">' + ico('info') + '반올림 · 계산 규칙</button></div>');
      card.querySelector('button').onclick = rulesModal;
      return card;
    }
    function linesCard(c) {
      var cf = d.config || {}, sup = d.party === 'supplier';
      var card = h('<div class="card" style="margin-top:16px"><div class="m-gb-pad m-gb-lines-h"><h3 class="m-gb-h3">정산 내역 <span class="muted small">마켓별 · 옵션별</span></h3></div><div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>마켓</th><th>옵션</th><th class="r">판매수량</th><th class="r">매출</th><th class="r">공급가</th><th class="r">' + (sup ? '공급사 수수료' : '판매 수수료') + '</th><th class="r">결제 수수료</th><th class="r">최종 정산 금액</th></tr></thead><tbody></tbody><tfoot></tfoot></table></div></div>');
      var tb = card.querySelector('tbody');
      var lines = d.lines || [];
      function fin(l) { return sup ? l.supplier_pay : (cf.channel === 'seller' ? l.seller_remit : l.seller_pay); }
      if (!c) tb.appendChild(h('<tr><td colspan="8"><div class="empty"><b>공동구매를 골라 주세요</b>왼쪽에서 공동구매를 고르면 주문으로 계산돼요.</div></td></tr>'));
      else if (!lines.length) tb.appendChild(h('<tr><td colspan="8"><div class="empty"><b>기간 안 주문이 없어요</b>공동구매 상세에서 주문을 올리거나 정산 기간을 바꿔 보세요.</div></td></tr>'));
      lines.forEach(function (l) {
        tb.appendChild(h('<tr><td class="first">' + esc(l.market) + '</td><td data-l="옵션">' + esc(l.option_name || '-') + (l.unmatched ? ' <span class="badge bad">조건에 없음</span>' : '') + '</td>' +
          '<td data-l="판매수량" class="r num">' + num(l.qty) + '</td><td data-l="매출" class="r num">' + won(l.sales) + (l.est ? ' <span class="m-gb-est">공구가로 계산</span>' : '') + '</td>' +
          '<td data-l="공급가" class="r num">' + won(l.purchase) + '</td><td data-l="' + (sup ? '공급사 수수료' : '판매 수수료') + '" class="r num"><div>' + won(sup ? l.supplier_fee : l.seller_fee) + '<div class="muted small">' + (sup ? (l.supplier_rate != null ? l.supplier_rate + '%' : '매입가') : l.seller_rate + '%') + '</div></div></td>' +
          '<td data-l="결제 수수료" class="r num">' + won(l.pay_fee) + '</td><td data-l="최종 정산 금액" class="r num"><b>' + won(fin(l)) + '</b></td></tr>'));
      });
      if (lines.length) {
        var t = d.totals;
        card.querySelector('tfoot').appendChild(h('<tr class="m-gb-total"><td class="first" colspan="2">합계</td><td data-l="판매수량" class="r num">' + num(t.qty) + '</td><td data-l="매출" class="r num">' + won(t.sales) + '</td><td data-l="공급가" class="r num">' + won(t.purchase) + '</td>' +
          '<td data-l="수수료" class="r num">' + won(sup ? t.supplier_fee : t.seller_fee) + '</td><td data-l="결제 수수료" class="r num">' + won(t.pay_fee) + '</td><td data-l="최종 정산 금액" class="r num"><b>' + won(sup ? t.supplier_pay : (cf.channel === 'seller' ? t.seller_remit : t.seller_pay)) + '</b></td></tr>'));
      }
      return card;
    }
    function rowOut(status) {
      var r = { title: d.title, campaign_id: d.campaign_id || null, party: d.party, recipient_name: d.recipient_name || null, period_from: d.period_from || null, period_to: d.period_to || null,
        base_date: d.base_date || null, pay_due_date: d.pay_due_date || null, status: status, config: d.config || {}, lines: d.lines || [], totals: d.totals || {},
        final_dir: d.final_dir || 'pay', final_amount: d.final_amount || 0, vat_included: !!d.vat_included, tax_invoice: d.tax_invoice || 'none', memo: d.memo || null };
      if (d.id) r.id = d.id;
      return r;
    }
    async function persist(status, extra) {
      if (!d.title) { toast('정산서명을 넣어 주세요', true); return null; }
      if (!d.campaign_id) { toast('공동구매를 골라 주세요', true); return null; }
      try {
        var saved = await save('settlements', Object.assign(rowOut(status), extra || {}));
        var wasNew = !d.id;
        d = JSON.parse(JSON.stringify(saved)); locked = d.status !== 'draft';
        if (wasNew) { history.replaceState(null, '', '#/settle/' + d.id); }
        if (!D.demo) toast(status === 'draft' ? '저장했어요' : '바꿨어요');
        draw();
        return d;
      } catch (e) { return null; }
    }
    async function confirmIt() {
      compute();
      if (!d.lines.length) { toast('정산할 주문이 없어요', true); return; }
      var v = C().withVat(d.final_amount, d.vat_included);
      if (!(await ask('정산서를 확정할까요?', '최종 ' + won(v.total) + ' (' + (d.final_dir === 'receive' ? '받을 돈' : '줄 돈') + '). 확정하면 숫자가 고정되고 받는 분 링크를 만들 수 있어요.', '확정'))) return;
      persist('confirmed', { confirmed_at: new Date().toISOString() });
    }
    async function unlock() {
      if (!(await ask('작성 중으로 되돌릴까요?', '받는 분 링크가 있으면 끊겨서 열리지 않아요. 숫자를 다시 계산할 수 있어요.', '되돌리기'))) return;
      locked = false; compute();
      persist('draft', { token: null, token_expires_at: null });
    }
    async function markPaid() {
      if (!(await ask(d.final_dir === 'receive' ? '입금 확인으로 바꿀까요?' : '지급 완료로 바꿀까요?', '통장에서 ' + (d.final_dir === 'receive' ? '들어온' : '보낸') + ' 금액을 확인한 뒤 눌러 주세요.', '바꾸기'))) return;
      persist('paid', { paid_at: new Date().toISOString() });
    }
    async function delIt() {
      if (!(await ask('정산서를 지울까요?', '받는 분 링크도 열리지 않아요.', '지우기'))) return;
      await remove('settlements', d.id, true); O.go('settle/list');
    }
    function linkUrl() { return PUBLIC_URL + '?t=' + d.token; }
    function linkModal() {
      var live = d.token && (!d.token_expires_at || d.token_expires_at > new Date().toISOString());
      var body = h('<div>' + (live ? '<p class="muted">받는 분은 로그인 없이 이 주소로 정산서를 보고 엑셀로 받을 수 있어요.' + (d.viewed_at ? ' <b>' + sdate(d.viewed_at) + ' 처음 열어 봤어요.</b>' : '') + '</p>' +
        '<div class="urlbox"><input class="input" readonly value="' + esc(linkUrl()) + '"><button class="btn pri" type="button" data-a="copy">' + ico('copy') + '복사</button></div>' +
        '<p class="muted small">만료: ' + (d.token_expires_at ? sdate(d.token_expires_at) : '없음') + '</p>'
        : '<p>받는 분 링크를 만들까요? 확정된 숫자만 보여요. 내부 숫자(브라이트비드 남는 돈' + (d.party === 'seller' ? ' · 공급가 쪽' : ' · 셀러 쪽') + ')는 안 보여요.</p>' +
          '<div class="field"><label>링크 기간</label><select class="input" name="days"><option value="7">7일</option><option value="30" selected>30일</option><option value="90">90일</option><option value="0">만료 없음</option></select></div>') + '</div>');
      var acts = live ? [{ label: '링크 끊기', onClick: async function (cl) { if (!(await ask('링크를 끊을까요?', '받는 분이 이 주소로 더는 못 열어요.', '끊기'))) return; cl(); persist(d.status, { token: null, token_expires_at: null }); } },
        { label: '열어 보기', onClick: function () { window.open(linkUrl(), '_blank', 'noopener'); } }, { label: '닫기', primary: true }]
        : [{ label: '취소' }, { label: '링크 만들기', primary: true, onClick: async function (cl) {
          var days = Number(body.querySelector('[name="days"]').value);
          var exp = days ? new Date(Date.now() + days * 864e5).toISOString() : null;
          cl();
          var saved = await persist(d.status === 'confirmed' ? 'sent' : d.status, { token: token(), token_expires_at: exp });
          if (saved) linkModal();
        } }];
      modal({ title: '받는 분 링크', body: body, actions: acts });
      var cp = body.querySelector('[data-a="copy"]');
      if (cp) cp.onclick = function () { var i = body.querySelector('input'); i.select(); (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).then(function () { toast('주소를 복사했어요'); }, function () { document.execCommand('copy'); toast('주소를 복사했어요'); }); };
    }
    function exportXlsx() {
      var c = camp() || {}, cf = d.config || {}, t = d.totals || {}, sup = d.party === 'supplier';
      var v = C().withVat(d.final_amount || 0, d.vat_included);
      var info = [['정산서', d.title || ''], ['받는 분', (d.recipient_name || '') + ' (' + PARTY[d.party] + ')'], ['공동구매', c.name || ''], ['셀러', c.seller_name || ''], ['판매 채널', CH[cf.channel] || ''],
        ['정산 기간', (d.period_from || '') + ' ~ ' + (d.period_to || '')], ['정산 기준일', d.base_date || ''], ['지급 예정일', d.pay_due_date || ''], ['상태', SET_ST[d.status]],
        ['결제 수수료 부담', BEARER[cf.pay_fee_bearer] || ''], ['VAT', d.vat_included ? '포함' : '별도'], ['세금계산서', TAX[d.tax_invoice || 'none']],
        [d.final_dir === 'receive' ? '최종 정산 금액 (받을 돈)' : '최종 정산 금액 (줄 돈)', v.total], ['공급가액', v.supply], ['부가세', v.vat]];
      if (D.demo) info.unshift(['※ 예시 데이터', '실제 금액이 아니에요']);
      var head = ['마켓', '옵션', '판매수량', '매출', '공급가', sup ? '공급사 수수료' : '판매 수수료', '결제 수수료', '최종 정산 금액'];
      var rows = [head].concat((d.lines || []).map(function (l) { return [l.market, l.option_name, l.qty, l.sales, l.purchase, sup ? l.supplier_fee : l.seller_fee, l.pay_fee, sup ? l.supplier_pay : (cf.channel === 'seller' ? l.seller_remit : l.seller_pay)]; }));
      rows.push(['합계', '', t.qty, t.sales, t.purchase, sup ? t.supplier_fee : t.seller_fee, t.pay_fee, sup ? t.supplier_pay : (cf.channel === 'seller' ? t.seller_remit : t.seller_pay)]);
      xlsxOut([{ name: '정산서', rows: info.concat([[], ['정산 내역']]).concat(rows), cols: [{ wch: 22 }, { wch: 28 }, { wch: 10 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 12 }, { wch: 16 }] }], fileSafe(d.title || '정산서') + '.xlsx');
    }
  }

  /* ================================================================
   * 4) 통계
   * ================================================================ */
  var AS = { st: 'all', range: 'month', unit: 'day', metric: 'sales', cmp: 'campaign', cid: '' };
  function renderStats(el, params) {
    loading(el);
    Promise.all([load(), calcReady]).then(function () {
      var q = (params && params.query) || {};
      if (q.c) AS.cid = q.c;
      drawStats(el);
    });
  }
  function drawStats(el) {
    dirty();
    if (D.demo && O.banner) O.banner('예시 숫자로 채운 미리보기예요 — 데이터 표가 준비되면 실제 주문으로 바뀌어요.', 'gb-demo');
    var t = today();
    var from = AS.range === 'all' ? '0000-00-00' : AS.range === 'year' ? t.slice(0, 4) + '-01-01' : AS.range === 'month' ? t.slice(0, 8) + '01' : addDays(t, -Number(AS.range) + 1);
    var cs = D.campaigns.filter(function (c) { return AS.st === 'all' || cStatus(c) === AS.st; });
    var ids = {}; cs.forEach(function (c) { ids[c.id] = c; });
    function collect(a, b) {
      var out = [];
      D.orders.forEach(function (o) {
        var c = ids[o.campaign_id];
        if (!c || o.ship_status === 'canceled') return;
        var d = String(o.ordered_at || '').slice(0, 10);
        if (!d || d < a || d > b) return;
        out.push({ c: c, d: d, no: o.order_no, qty: Number(o.qty) || 0, amt: orderAmount(c, o), opt: o.option_name });
      });
      return out;
    }
    function total(rs) { var x = { sales: 0, qty: 0, orders: {} }; rs.forEach(function (r) { x.sales += r.amt; x.qty += r.qty; x.orders[r.c.id + '|' + r.no] = 1; }); x.n = Object.keys(x.orders).length; return x; }
    var rows = collect(from, t), tot = total(rows);
    // 12-10 사장님 "통계 보강": 바로 앞 같은 길이 기간과 비교 (이번 달 = 지난달 1일 ~ 같은 날짜 · 올해 = 작년 같은 날까지)
    var prev = null, prevLbl = '';
    if (AS.range === 'month') {
      var pm = new Date(t.slice(0, 4), Number(t.slice(5, 7)) - 2, 1), pmEnd = new Date(pm.getFullYear(), pm.getMonth() + 1, 0).getDate();
      var pf = ymd(pm), pt = pf.slice(0, 8) + pad(Math.min(Number(t.slice(8, 10)), pmEnd));
      prev = total(collect(pf, pt)); prevLbl = '지난달 같은 기간(' + short(pf) + '~' + short(pt) + ')';
    } else if (AS.range === 'year') {
      var py = String(Number(t.slice(0, 4)) - 1);
      prev = total(collect(py + '-01-01', py + t.slice(4))); prevLbl = '작년 같은 기간';
    } else if (AS.range !== 'all') {
      var n = Number(AS.range);
      prev = total(collect(addDays(from, -n), addDays(from, -1))); prevLbl = '그 전 ' + n + '일';
    }
    function delta(cur, old) {
      if (!prev) return '';
      if (!old) return cur ? '<span class="m-gb-dt up">새로 생김</span>' : '';
      var p = Math.round((cur - old) / old * 100);
      return '<span class="m-gb-dt ' + (p > 0 ? 'up' : p < 0 ? 'down' : '') + '" title="' + esc(prevLbl) + ' ' + num(old) + '">' + (p > 0 ? '▲ ' : p < 0 ? '▼ ' : '') + Math.abs(p) + '%</span>';
    }
    var due = D.settlements.filter(function (s) { return s.status !== 'paid' && s.final_dir !== 'receive'; }).reduce(function (a, s) { return a + (Number(s.final_amount) || 0); }, 0);
    el.innerHTML = '';
    el.appendChild(h('<div class="head"><div><h1>통계 ' + demoTag() + '</h1><p>매출과 주문 흐름을 한눈에 보고, 공동구매별 · 셀러별 성과를 비교해 봐요.</p></div>' +
      '<div class="acts"><span class="muted small m-gb-upd">마지막 업데이트 ' + (D.at ? pad(D.at.getHours()) + ':' + pad(D.at.getMinutes()) : '-') + '</span><button class="btn" data-a="re">' + ico('refresh') + '새로 불러오기</button></div></div>'));
    el.querySelector('[data-a="re"]').onclick = function () { loading(el); load(true).then(function () { drawStats(el); }); };
    var ourSales = h('<div class="m-gb-our"></div>'); el.appendChild(ourSales);   // 우리 매출 · 셀러 누적 순위 (벤더팀 모듈이 채움)
    var tb = h('<div class="toolbar"></div>');
    tb.appendChild(chips([['all', '전체'], ['active', '진행 중'], ['scheduled', '대기'], ['ended', '종료']], AS.st, function (v) { AS.st = v; drawStats(el); }));
    tb.appendChild(h('<span class="m-gb-grow"></span>'));
    tb.appendChild(chips([['month', '이번 달'], ['30', '30일'], ['90', '90일'], ['year', '올해'], ['all', '전체']], AS.range, function (v) { AS.range = v; drawStats(el); }));
    el.appendChild(tb);
    var vs = prev ? prevLbl + ' 대비' : '';
    var aov = tot.n ? Math.round(tot.sales / tot.n) : 0, paov = prev && prev.n ? Math.round(prev.sales / prev.n) : 0;
    el.appendChild(h('<div class="kpis">' + kpiH('매출', num(tot.sales), '원', delta(tot.sales, prev && prev.sales) + ' ' + esc(vs)) + kpiH('주문', num(tot.n), '건', delta(tot.n, prev && prev.n) + ' ' + esc(vs)) +
      kpiH('판매수량', num(tot.qty), '개', delta(tot.qty, prev && prev.qty) + ' ' + esc(vs)) + kpiH('객단가', num(aov), '원', delta(aov, paov) + ' 주문 1건 평균') +
      (due > 0 ? kpi('정산 예정', num(due), '원', '지급 완료 전 정산서 합') : '') + '</div>'));

    // 기간별 흐름
    var flow = h('<div class="card m-gb-pad m-gb-chartcard"><div class="m-gb-ch-h"><h3 class="m-gb-h3">기간별 매출 · 주문</h3><span class="m-gb-grow"></span></div><div class="m-gb-chart"></div></div>');
    var ch = flow.querySelector('.m-gb-ch-h');
    ch.appendChild(chips([['sales', '매출'], ['orders', '주문']], AS.metric, function (v) { AS.metric = v; drawStats(el); }));
    ch.appendChild(chips([['day', '일'], ['week', '주'], ['month', '월']], AS.unit, function (v) { AS.unit = v; drawStats(el); }));
    var buckets = bucketize(rows, AS.unit, AS.range === 'all' ? (rows.length ? rows.reduce(function (m, r) { return r.d < m ? r.d : m; }, t) : t) : from, t);
    flow.querySelector('.m-gb-chart').appendChild(columnChart(buckets.map(function (b) { return { label: b.label, tip: b.tip, value: AS.metric === 'sales' ? b.sales : b.orders, sub: AS.metric === 'sales' ? b.orders : b.sales }; }),
      AS.metric === 'sales' ? won : function (v) { return num(v) + '건'; }, AS.metric === 'sales' ? function (v) { return num(v) + '건'; } : won));
    var duo = h('<div class="m-gb-duo"></div>'); el.appendChild(duo); duo.appendChild(flow);

    // 공동구매별 · 셀러별 비교
    var cmp = h('<div class="card m-gb-pad m-gb-chartcard"><div class="m-gb-ch-h"><h3 class="m-gb-h3">성과 비교</h3><span class="m-gb-grow"></span></div><div></div></div>');
    cmp.querySelector('.m-gb-ch-h').appendChild(chips([['campaign', '공동구매별'], ['seller', '셀러별']], AS.cmp, function (v) { AS.cmp = v; drawStats(el); }));
    var g = {};
    rows.forEach(function (r) {
      var k = AS.cmp === 'seller' ? (r.c.seller_id || norm(r.c.seller_name) || '셀러 미정') : r.c.id;   // 같은 셀러의 여러 공동구매는 한 줄로
      var x = g[k] = g[k] || { label: AS.cmp === 'seller' ? (r.c.seller_name || '셀러 미정') : r.c.name, sub: AS.cmp === 'seller' ? '' : (r.c.seller_name || ''), auto: AS.cmp !== 'seller' && isAuto(r.c), camps: {}, sales: 0, qty: 0, orders: {}, id: r.c.id };
      x.camps[r.c.id] = 1;
      x.sales += r.amt; x.qty += r.qty; x.orders[r.c.id + '|' + r.no] = 1;
    });
    var gl = Object.keys(g).map(function (k) { var x = g[k]; x.orderN = Object.keys(x.orders).length; if (AS.cmp === 'seller') x.sub = '공동구매 ' + Object.keys(x.camps).length + '개'; return x; }).sort(function (a, b) { return b.sales - a.sales; }).slice(0, 12);
    cmp.lastElementChild.appendChild(hbars(gl, AS.cmp === 'campaign' ? function (x) { AS.cid = x.id; drawStats(el); setTimeout(function () { var r = el.querySelector('.m-gb-report'); if (r) r.scrollIntoView({ behavior: 'smooth' }); }, 30); } : null));
    duo.appendChild(cmp);

    // 공동구매별 상세 리포트
    if (!AS.cid && gl.length && AS.cmp === 'campaign') AS.cid = gl[0].id;   // 상세 리포트는 이 기간 매출 1등 공구로 먼저 열림 (오늘 막 시작한 0원 공구 말고)
    el.appendChild(campaignReport(el));
    var ourHist = h('<div class="m-gb-our m-gb-hist"></div>'); el.appendChild(ourHist);   // 공구 진행 내역(월별) — 12-10 벤더팀 '공구 진행 · 셀러 순위'를 통계로 합침
    if (O.statsTop) O.statsTop(ourSales, ourHist);
  }
  function bucketize(rows, unit, from, to) {
    var out = [], map = {};
    function key(d) {
      if (unit === 'month') return d.slice(0, 7);
      if (unit === 'week') { var x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return ymd(x); }
      return d;
    }
    var cur = key(from), end = key(to), guard = 0;
    while (cur <= end && guard++ < 800) {
      var b = { k: cur, sales: 0, orders: 0, nos: {} };
      if (unit === 'month') { b.label = Number(cur.slice(5, 7)) + '월'; b.tip = cur.slice(0, 4) + '년 ' + Number(cur.slice(5, 7)) + '월'; }
      else if (unit === 'week') { b.label = short(cur); b.tip = sdate(cur) + ' 주'; }
      else { b.label = short(cur); b.tip = sdate(cur); }
      map[cur] = b; out.push(b);
      if (unit === 'month') { var y = Number(cur.slice(0, 4)), m = Number(cur.slice(5, 7)); cur = (m === 12 ? y + 1 : y) + '-' + pad(m === 12 ? 1 : m + 1); }
      else cur = addDays(cur, unit === 'week' ? 7 : 1);
    }
    rows.forEach(function (r) { var b = map[key(r.d)]; if (!b) return; b.sales += r.amt; if (!b.nos[r.c.id + '|' + r.no]) { b.nos[r.c.id + '|' + r.no] = 1; b.orders++; } });
    return out;
  }
  function niceMax(v) { if (v <= 0) return 1; var p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; }
  function shortWon(v) { v = Number(v) || 0; if (Math.abs(v) >= 1e8) return (v / 1e8).toFixed(v % 1e8 ? 1 : 0) + '억'; if (Math.abs(v) >= 1e4) return Math.round(v / 1e4).toLocaleString('ko-KR') + '만'; return num(v); }
  // 세로 막대 + 위에 마우스를 올리면 값. 직접 SVG.
  function columnChart(data, fmt, subFmt) {
    var W = 960, H = 260, L = 52, R = 12, T = 16, B = 30;
    var max = niceMax(Math.max.apply(null, data.map(function (d) { return d.value; }).concat([0])));
    var n = Math.max(1, data.length), cw = (W - L - R) / n, bw = Math.max(2, Math.min(28, cw * 0.62));
    var every = Math.ceil(n / 12);
    var svg = '<svg class="m-gb-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="기간별 그래프">';
    var empty = !data.some(function (d) { return d.value; });
    for (var i = 0; i <= 4; i++) {
      var y = T + (H - T - B) * (1 - i / 4);
      if (empty && i) { svg += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '" class="gl"/>'; continue; }
      svg += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '" class="gl"/><text x="' + (L - 8) + '" y="' + (y + 4) + '" class="yl">' + shortWon(max * i / 4) + '</text>';
    }
    data.forEach(function (d, k) {
      var x = L + cw * k + (cw - bw) / 2, hgt = (H - T - B) * (d.value / max), y = H - B - hgt;
      svg += '<g class="col" data-k="' + k + '"><rect class="hit" x="' + (L + cw * k) + '" y="' + T + '" width="' + cw + '" height="' + (H - T - B) + '"/>' +
        '<rect class="bar" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(0, hgt).toFixed(1) + '" rx="' + Math.min(4, bw / 3).toFixed(1) + '"/></g>';
      if (k % every === 0) svg += '<text x="' + (L + cw * k + cw / 2).toFixed(1) + '" y="' + (H - 10) + '" class="xl">' + esc(d.label) + '</text>';
    });
    svg += '</svg>';
    var box = h('<div class="m-gb-chartbox">' + svg + '<div class="m-gb-tip" hidden></div></div>');
    if (!data.some(function (d) { return d.value; })) box.appendChild(h('<div class="m-gb-nodata">이 기간에는 주문이 없어요</div>'));
    var tip = box.querySelector('.m-gb-tip');
    box.querySelectorAll('.col').forEach(function (g) {
      g.addEventListener('mouseenter', function () {
        var d = data[Number(g.dataset.k)];
        tip.innerHTML = '<b>' + esc(d.tip) + '</b><span>' + esc(fmt(d.value)) + '</span><small>' + esc(subFmt(d.sub)) + '</small>';
        tip.hidden = false;
        var r = g.querySelector('.hit').getBoundingClientRect(), br = box.getBoundingClientRect();
        tip.style.left = Math.min(br.width - 150, Math.max(0, r.left - br.left + r.width / 2 - 70)) + 'px';
        g.classList.add('on');
      });
      g.addEventListener('mouseleave', function () { tip.hidden = true; g.classList.remove('on'); });
    });
    return box;
  }
  // 가로 막대 비교 (매출 기준, 옆에 주문 · 수량)
  function hbars(list, onPick) {
    if (!list.length) return h('<div class="empty">비교할 주문이 없어요</div>');
    var max = Math.max.apply(null, list.map(function (x) { return x.sales; })) || 1;
    var el = h('<div class="m-gb-hbars"></div>');
    list.forEach(function (x, i) {
      var r = h('<div class="m-gb-hb' + (onPick ? ' click' : '') + '"><div class="m-gb-hb-l"><span class="rk">' + (i + 1) + '</span><div class="stack"><b>' + esc(x.label) + (x.auto ? autoTag({ source: 'blogpay' }) : '') + '</b>' + (x.sub ? '<small>' + esc(x.sub) + '</small>' : '') + '</div></div>' +
        '<div class="m-gb-hb-b"><i style="width:' + (x.sales / max * 100).toFixed(1) + '%"></i></div><div class="m-gb-hb-v num"><b>' + won(x.sales) + '</b><small>' + num(x.orderN) + '건 · ' + num(x.qty) + '개</small></div></div>');
      if (onPick) r.onclick = function () { onPick(x); };
      el.appendChild(r);
    });
    return el;
  }
  function campaignReport(root) {
    var cs = D.campaigns.slice().sort(function (a, b) { return String(b.start_date || '').localeCompare(String(a.start_date || '')); });
    if (!AS.cid || !campaignById(AS.cid)) { var started = cs.filter(function (x) { return x.start_date && x.start_date <= today(); }); AS.cid = (started[0] || cs[0] || {}).id || ''; }
    var c = campaignById(AS.cid);
    var card = h('<div class="card m-gb-pad m-gb-chartcard m-gb-report"><div class="m-gb-ch-h"><h3 class="m-gb-h3">공동구매 상세 리포트</h3><span class="m-gb-grow"></span>' +
      '<select class="input m-gb-sel">' + cs.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === AS.cid ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select>' +
      '<button class="btn sm" data-a="x">' + ico('download') + '엑셀</button></div><div class="m-gb-rep-b"></div></div>');
    card.querySelector('select').onchange = function () { AS.cid = this.value; drawStats(root); };
    var b = card.querySelector('.m-gb-rep-b');
    if (!c) { b.appendChild(h('<div class="empty">공동구매가 없어요</div>')); return card; }
    var a = agg(c), os = ordersOf(c.id).filter(function (o) { return o.ship_status !== 'canceled'; });
    var start = c.start_date || os.reduce(function (m, o) { return o.ordered_at && o.ordered_at < m ? o.ordered_at : m; }, '9999');
    var last = c.end_date && c.end_date < today() ? c.end_date : today();
    var days = Math.max(1, Math.min(120, dayDiff(start, last) + 1));
    var daily = []; for (var i = 0; i < days; i++) daily.push({ d: addDays(start, i), sales: 0, qty: 0, nos: {} });
    var opt = {};
    os.forEach(function (o) {
      var amt = orderAmount(c, o), q = Number(o.qty) || 0, k = dayDiff(start, String(o.ordered_at || start).slice(0, 10));
      if (k >= 0 && k < days) { daily[k].sales += amt; daily[k].qty += q; daily[k].nos[o.order_no] = 1; }
      var x = opt[o.option_name || '-'] = opt[o.option_name || '-'] || { name: o.option_name || '-', qty: 0, sales: 0 };
      x.qty += q; x.sales += amt;
    });
    var optL = Object.keys(opt).map(function (k) { return opt[k]; }).sort(function (x, y) { return y.sales - x.sales; });
    b.appendChild(h('<div class="m-gb-rep-k"><div><small>셀러</small><b>' + esc(c.seller_name || '-') + '</b></div><div><small>기간</small><b>' + sdate(c.start_date) + ' ~ ' + sdate(c.end_date) + '</b></div>' +
      '<div><small>매출</small><b class="num">' + won(a.sales) + '</b></div><div><small>주문 · 수량</small><b class="num">' + num(a.orders) + '건 · ' + num(a.qty) + '개</b></div><div><small>하루 평균</small><b class="num">' + won(Math.round(a.sales / days)) + '</b></div></div>'));
    b.appendChild(h('<div class="m-gb-sub">일차별 판매</div>'));
    b.appendChild(columnChart(daily.map(function (d, k) { return { label: (k + 1) + '일차', tip: (k + 1) + '일차 · ' + sdate(d.d), value: d.sales, sub: Object.keys(d.nos).length }; }), won, function (v) { return num(v) + '건'; }));
    b.appendChild(h('<div class="m-gb-sub">옵션별 판매</div>'));
    var tot = optL.reduce(function (s, x) { return s + x.sales; }, 0) || 1;
    var ot = h('<div class="m-gb-opts"></div>');
    if (!optL.length) ot.appendChild(h('<div class="empty">주문이 없어요</div>'));
    optL.forEach(function (x) { ot.appendChild(h('<div class="m-gb-opt"><span>' + esc(x.name) + '</span><div class="m-gb-hb-b"><i style="width:' + (x.sales / tot * 100).toFixed(1) + '%"></i></div><b class="num">' + won(x.sales) + '</b><small class="num">' + num(x.qty) + '개 · ' + (x.sales / tot * 100).toFixed(1) + '%</small></div>')); });
    b.appendChild(ot);
    card.querySelector('[data-a="x"]').onclick = function () {
      var info = [['공동구매명', c.name], ['셀러', c.seller_name || ''], ['진행 기간', (c.start_date || '') + ' ~ ' + (c.end_date || '')], ['판매 채널', CH[c.channel] || ''], ['매출', a.sales], ['주문', a.orders], ['판매수량', a.qty]];
      if (D.demo) info.unshift(['※ 예시 데이터', '실제 금액이 아니에요']);
      xlsxOut([
        { name: '요약', rows: info, cols: [{ wch: 14 }, { wch: 30 }] },
        { name: '일차별', rows: [['일차', '날짜', '주문', '판매수량', '매출']].concat(daily.map(function (d, k) { return [(k + 1) + '일차', d.d, Object.keys(d.nos).length, d.qty, d.sales]; })) },
        { name: '옵션별', rows: [['옵션', '판매수량', '매출', '비중(%)']].concat(optL.map(function (x) { return [x.name, x.qty, x.sales, Math.round(x.sales / tot * 1000) / 10]; })) }
      ], fileSafe(c.name) + '_' + fileSafe(c.seller_name || '셀러') + '_상세_리포트.xlsx');
    };
    return card;
  }

  /* ================================================================
   * 예시 데이터 (표가 없을 때만. 이름 · 금액 모두 '예시')
   * ================================================================ */
  var DEMO_PRODUCTS = [
    { id: 'demo-p1', name: '예시 · 캐시미어 머플러', price: 39000, cost: 21000, options: [{ name: '머플러 그레이', sale_price: 39000 }, { name: '머플러 베이지', sale_price: 39000 }, { name: '머플러 2개 세트', sale_price: 72000 }] },
    { id: 'demo-p2', name: '예시 · 실버 링 귀걸이', price: 29000, cost: 12000, options: [{ name: '귀걸이 S', sale_price: 29000 }, { name: '귀걸이 M', sale_price: 32000 }] },
    { id: 'demo-p3', name: '예시 · 여행용 파우치', price: 19000, cost: 8000, options: [{ name: '파우치 단품', sale_price: 19000 }] }
  ];
  function demoFill() {
    var t = today(), seed = 7;
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    function items(p, rate) { return p.options.map(function (o) { return { product_id: p.id, product_name: p.name, option_name: o.name, gb_price: o.sale_price, cost_price: Math.round(o.sale_price * 0.55 / 100) * 100, seller_rate: rate, supplier_rate: 30 }; }); }
    D.campaigns = [
      { id: 'demo-c1', name: '예시 · 겨울 머플러 공구', seller_name: '예시 셀러 하나', supplier_name: '예시 공급사', channel: 'own', start_date: addDays(t, -9), end_date: addDays(t, 4), items: items(DEMO_PRODUCTS[0], 20),
        seller_rate_mode: 'same', seller_rate: 20, supplier_mode: 'rate', supplier_rate_mode: 'same', supplier_rate: 30, pay_fee_rate: 3.3, pay_fee_bearer: 'company', manager: '예시 담당',
        events: [{ type: 'first', title: '선착순 50명 손난로', gift: '손난로', winners: 50, min_amount: 39000, target_options: [], per_qty: 1 }], max_events: 5 },
      { id: 'demo-c2', name: '예시 · 실버 귀걸이 공구', seller_name: '예시 셀러 둘', supplier_name: '예시 주얼리', channel: 'seller', start_date: addDays(t, -40), end_date: addDays(t, -30), items: items(DEMO_PRODUCTS[1], 15),
        seller_rate_mode: 'same', seller_rate: 15, supplier_mode: 'cost', supplier_rate_mode: 'same', pay_fee_rate: 3, pay_fee_bearer: 'seller', events: [], max_events: 5 },
      { id: 'demo-c3', name: '예시 · 여행 파우치 공구', seller_name: '예시 셀러 셋', supplier_name: '예시 공급사', channel: 'own', start_date: addDays(t, 6), end_date: addDays(t, 12), items: items(DEMO_PRODUCTS[2], 18),
        seller_rate_mode: 'same', seller_rate: 18, supplier_mode: 'rate', supplier_rate_mode: 'same', supplier_rate: 28, pay_fee_rate: 3.3, pay_fee_bearer: 'company', events: [], max_events: 5 },
      { id: 'demo-c5', source: 'blogpay', name: '[예시 셀러 하나] 예시 · 실버 링 귀걸이 ' + Number(addDays(t, -3).slice(5, 7)) + '/' + Number(addDays(t, -3).slice(8, 10)) + '~', seller_name: '예시 셀러 하나', channel: 'own', start_date: addDays(t, -3), end_date: null, items: items(DEMO_PRODUCTS[1], null).map(function (i) { delete i.cost_price; delete i.seller_rate; delete i.supplier_rate; return i; }),
        seller_rate_mode: 'same', supplier_mode: 'rate', supplier_rate_mode: 'same', pay_fee_bearer: 'company', events: [], max_events: 5 },
      { id: 'demo-c4', name: '예시 · 가을 머플러 1차', seller_name: '예시 셀러 하나', supplier_name: '예시 공급사', channel: 'own', start_date: addDays(t, -75), end_date: addDays(t, -68), items: items(DEMO_PRODUCTS[0], 20),
        seller_rate_mode: 'same', seller_rate: 20, supplier_mode: 'rate', supplier_rate_mode: 'same', supplier_rate: 30, pay_fee_rate: 3.3, pay_fee_bearer: 'company', events: [], max_events: 5 }
    ];
    D.orders = []; var oid = 1;
    D.campaigns.forEach(function (c) {
      if (c.start_date > t) return;
      var last = c.end_date < t ? c.end_date : t, days = dayDiff(c.start_date, last) + 1;
      for (var k = 0; k < days; k++) {
        var n = Math.round((k === 0 ? 14 : 3 + 9 * Math.exp(-k / 3)) * (0.6 + rnd() * 0.8));
        for (var j = 0; j < n; j++) {
          var it = c.items[Math.floor(rnd() * c.items.length)], q = rnd() < 0.85 ? 1 : 2, dd = addDays(c.start_date, k);
          var st = dd < addDays(t, -5) ? 'delivered' : dd < addDays(t, -2) ? 'shipped' : 'ready';
          if (rnd() < 0.04) st = 'canceled';
          D.orders.push({ id: oid++, campaign_id: c.id, order_no: 'EX' + dd.replace(/-/g, '').slice(2) + '-' + pad(j + 1), market: c.channel === 'own' ? (rnd() < 0.7 ? '자사몰' : '네이버') : '셀러몰',
            option_name: it.option_name, qty: q, amount: it.gb_price * q, ordered_at: dd, buyer: '예시 고객' + (oid % 97), ship_status: st });
          if (isAuto(c)) { var lo = D.orders[D.orders.length - 1]; lo.market = '블로그페이'; lo.source = 'blogpay'; lo.buyer = null; if (lo.ship_status === 'delivered') lo.ship_status = 'shipped'; }
        }
      }
    });
    D.samples = [
      { id: 'demo-s1', seller_name: '예시 셀러 셋', product_name: DEMO_PRODUCTS[2].name, option_name: '파우치 단품', qty: 1, sent_at: addDays(t, -6), tracking_no: '예시-0001', ship_status: 'arrived', decision: 'go', campaign_id: 'demo-c3', manager: '예시 담당', created_at: addDays(t, -7) + 'T10:00:00' },
      { id: 'demo-s2', seller_name: '예시 셀러 넷', product_name: DEMO_PRODUCTS[1].name, option_name: '귀걸이 S', qty: 2, sent_at: addDays(t, -2), tracking_no: '예시-0002', ship_status: 'sent', decision: 'review', manager: '예시 담당', created_at: addDays(t, -2) + 'T10:00:00' },
      { id: 'demo-s3', seller_name: '예시 셀러 다섯', product_name: DEMO_PRODUCTS[0].name, option_name: '머플러 베이지', qty: 1, sent_at: null, ship_status: 'ready', decision: 'review', memo: '주소 받는 중', created_at: addDays(t, -1) + 'T10:00:00' },
      { id: 'demo-s4', seller_name: '예시 셀러 여섯', product_name: DEMO_PRODUCTS[1].name, option_name: '귀걸이 M', qty: 1, sent_at: addDays(t, -20), tracking_no: '예시-0003', ship_status: 'arrived', decision: 'no', memo: '일정이 안 맞음', created_at: addDays(t, -21) + 'T10:00:00' }
    ];
    D.settlements = [];
    [['demo-c4', 'seller', 'paid', -60, -55], ['demo-c2', 'seller', 'sent', -25, -3], ['demo-c2', 'supplier', 'confirmed', -25, 5]].forEach(function (x, i) {
      var c = campaignById(x[0]), cfg = cfgOf(c);
      var r = window.GBCalc.buildLines(ordersOf(c.id), Object.assign({}, cfg, { from: c.start_date, to: c.end_date }));
      var f = window.GBCalc.finalFor(x[1], cfg.channel, r.totals);
      D.settlements.push({ id: 'demo-t' + (i + 1), campaign_id: c.id, title: c.name + ' 정산서' + (x[1] === 'supplier' ? ' (공급사)' : ''), party: x[1], recipient_name: x[1] === 'supplier' ? c.supplier_name : c.seller_name,
        period_from: c.start_date, period_to: c.end_date, base_date: addDays(t, x[3]), pay_due_date: addDays(t, x[4]), status: x[2], config: cfg, lines: r.lines, totals: r.totals,
        final_dir: f.dir, final_amount: f.amount, vat_included: true, tax_invoice: x[2] === 'paid' ? 'issued' : 'todo', token: x[2] === 'sent' ? 'demo' : null, paid_at: x[2] === 'paid' ? addDays(t, x[4]) + 'T10:00:00' : null, created_at: addDays(t, x[3]) + 'T09:00:00' });
    });
  }
  // 예시 데이터를 만들려면 계산기가 있어야 하므로 load 는 calcReady 뒤에
  function load(force) { return calcReady.then(function () { return loadRaw(force); }); }

  /* ================================================================
   * 메뉴 등록 — 사이드바 '공동구매' 묶음: 공동구매 현황 · 샘플 · 정산 · 통계
   * ================================================================ */
  function guard(fn) { return function (el, params) { try { fn(el, params); } catch (e) { console.error(e); el.innerHTML = '<div class="card empty"><b>화면을 그리다 문제가 생겼어요</b>' + esc(e.message) + '</div>'; } }; }
  O.register({ id: 'gonggu', group: 'gonggu', title: '공동구매 현황', icon: ico('calendar'), order: 10, routes: ['gonggu'], render: guard(renderGonggu) });
  O.register({ id: 'samples', group: 'gonggu', title: '샘플', icon: ico('box'), order: 20, routes: ['samples'], render: guard(renderSamples),
    badge: function () { return D.loaded ? D.samples.filter(function (s) { return (s.ship_status || 'ready') === 'ready'; }).length : 0; } });
  O.register({ id: 'settle', group: 'gonggu', title: '정산', icon: ico('won'), order: 30, routes: ['settle'], render: guard(renderSettle),
    badge: function () { return D.loaded ? D.settlements.filter(function (s) { return (s.status === 'confirmed' || s.status === 'sent') && s.pay_due_date && s.pay_due_date <= today(); }).length : 0; } });
  O.register({ id: 'stats', group: 'gonggu', title: '통계', icon: ico('chart'), order: 40, routes: ['stats', 'vendor-margin'], render: guard(renderStats) });   // vendor-margin = 옛 벤더팀 '공구 진행 · 셀러 순위' 주소 (12-10 통계로 합침)
})();
