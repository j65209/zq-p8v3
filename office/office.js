/* global BB */
/* 브라이트비드 오피스 (/office) — 틀(PIN 입장 · 사이드바 · 해시 주소 · 공통 도구) + 카탈로그 · 링크 관리 · 상품 관리
   다른 기능은 office/mod-<이름>.js 가 OFFICE.register 로 붙는다 (약속은 office/MODULES.md).
   데이터 규칙: supabase/office-catalog.sql (cat_links · cat_link_visits · cat_proposals · cat_link_stats). */
(function () {
  'use strict';

  var MODULES = ['sellers', 'settle', 'vendor'];                     // mod-<이름>.js · .css 를 불러옴 (없으면 건너뜀). 전자계약 'contract' 는 꺼 둠 (12-10 사장님)
  var SITE = 'https://brightbeed.kr';
  var GROUPS = [['catalog', '카탈로그'], ['seller', '셀러'], ['gonggu', '공동구매'], ['vendor', '벤더팀'], ['contract', '계약']];
  var HOME_URL = 'https://ws.beaduniverse.kr/';   // 홈 = 오피스앱 첫 화면
  var HIDE_NAV = ['settle'];   // 사이드바에서만 숨김 (주소 #/settle · 정산서 기록은 그대로). 12-10 사장님 "정산 카테고리는 필요없을듯"


  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------- 아이콘 ---------- */
  var IC = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9v11a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
    ext: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    chev: '<path d="M15 6l-6 6 6 6"/>',
    right: '<path d="M9 6l6 6-6 6"/>',
    out: '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4"/><path d="M10 17l-5-5 5-5"/><path d="M5 12h11"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h9"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.01"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
    file: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M8 13h8M8 17h6"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    sign: '<path d="M4 20h16"/><path d="M14.5 4.5l5 5L9 20H4v-5z"/>',
    gift: '<rect x="3" y="8" width="18" height="5" rx="1"/><path d="M5 13v7h14v-7M12 8v12M12 8S10 3 7.5 4.5 9 8 12 8zM12 8s2-5 4.5-3.5S15 8 12 8z"/>',
    send: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>',
    star: '<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.3l1-6.2L3 9.7l6.2-.9z"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    down: '<path d="M12 4v12M6 11l6 6 6-6M4 20h16"/>',
    ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>'
  };
  function icon(n) { if (/^\s*<svg/.test(n || '')) return n; return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + (IC[n] || IC.grid) + '</svg>'; }
  function hydrate(root) { $$('i[data-i]', root).forEach(function (el) { el.outerHTML = icon(el.dataset.i); }); }

  /* ---------- 공통 도구 ---------- */
  var toastTimer;
  function toast(msg, bad) {
    var t = $('#toast'); t.textContent = msg; t.classList.toggle('bad', !!bad); t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('on'); }, bad ? 4200 : 2400);
  }
  function confirmBox(title, body, okLabel) {
    return new Promise(function (res) {
      var d = $('#dlgConfirm');
      $('#cfTitle').textContent = title; $('#cfBody').textContent = body || ''; $('#cfYes').textContent = okLabel || '확인';
      var done = function (v) { $('#cfYes').onclick = $('#cfNo').onclick = null; d.onclose = null; if (d.open) d.close(); res(v); };
      $('#cfYes').onclick = function () { done(true); }; $('#cfNo').onclick = function () { done(false); };
      d.onclose = function () { done(false); };
      d.showModal();
    });
  }
  function modal(o) {
    var d = document.createElement('dialog'); if (o.wide) d.className = 'wide';
    d.innerHTML = '<div class="dlg"><div class="dlg-h"><h2></h2><button class="x" type="button" data-close>' + icon('x') + '</button></div><div class="dlg-b"></div><div class="dlg-f"></div></div>';
    $('h2', d).textContent = o.title || '';
    var b = $('.dlg-b', d); if (typeof o.body === 'string') b.innerHTML = o.body; else if (o.body) b.appendChild(o.body);
    var close = function () { if (d.open) d.close(); };
    var f = $('.dlg-f', d);
    (o.actions || [{ label: '닫기' }]).forEach(function (a) {
      var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn' + (a.primary ? ' pri' : ''); btn.textContent = a.label;
      btn.onclick = function () { if (a.onClick) a.onClick(close); else close(); }; f.appendChild(btn);
    });
    $('[data-close]', d).onclick = close;
    d.addEventListener('close', function () { d.remove(); if (o.onClose) o.onClose(); });
    document.body.appendChild(d); hydrate(d); d.showModal();
    return close;
  }
  var fmt = {
    won: function (n) { return n === null || n === undefined || n === '' || isNaN(n) ? '–' : Number(n).toLocaleString('ko-KR') + '원'; },
    ago: function (iso) {
      if (!iso) return '–';
      var m = Math.round((Date.now() - new Date(iso)) / 60000);
      if (m < 1) return '방금'; if (m < 60) return m + '분 전'; if (m < 1440) return Math.round(m / 60) + '시간 전';
      if (m < 1440 * 7) return Math.round(m / 1440) + '일 전';
      return fmt.date(iso);
    },
    date: function (iso) { return iso ? new Date(iso).toLocaleDateString('ko-KR', { year: '2-digit', month: 'numeric', day: 'numeric' }) : '–'; },
    pct: function (n) { return n === null || n === undefined || n === '' ? '–' : (Math.round(Number(n) * 100) / 100) + '%'; }
  };
  function csv(rows, filename) {
    var body = rows.map(function (r) {
      return r.map(function (v) { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',');
    }).join('\r\n');
    var blob = new Blob(['﻿' + body], { type: 'text/csv;charset=utf-8' });   // BOM: 엑셀에서 한글 안 깨짐
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename || '내보내기.csv';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function go(route) { location.hash = '#/' + String(route || '').replace(/^#?\/?/, ''); }
  function isMissingTable(e) {
    if (!e) return false;
    return e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || e.code === 'PGRST204' ||
      /does not exist|Could not find the (table|.*column)/i.test(e.message || '');
  }
  var banners = {};
  function banner(msg, key) {          // msg 가 빈칸이면 그 띠를 내림
    if (msg) banners[key || msg] = msg; else delete banners[key];
    var el = $('#banner'), list = Object.keys(banners).map(function (k) { return banners[k]; });
    el.innerHTML = icon('alert') + '<span>' + list.map(esc).join(' · ') + '</span>'; el.hidden = !list.length;
  }
  async function copyText(s) {
    try { await navigator.clipboard.writeText(s); return true; } catch (e) {
      var t = document.createElement('textarea'); t.value = s; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e2) { ok = false; } t.remove(); return ok;
    }
  }
  function linkUrl(l) { return SITE + '/c/?t=' + encodeURIComponent(l.token); }

  /* ---------- 모듈 등록 · 사이드바 ---------- */
  var mods = [], searchFn = null;
  var OFFICE = window.OFFICE = {
    sb: null, toast: toast, confirm: confirmBox, modal: modal, fmt: fmt, csv: csv, go: go, esc: esc, icon: icon,
    isMissingTable: isMissingTable, banner: banner,
    register: function (m) {
      if (!m || !m.id || !m.routes || !m.routes.length) { console.warn('[OFFICE] 등록 형식이 맞지 않아요', m); return; }
      mods = mods.filter(function (x) { return x.id !== m.id; }); mods.push(m);
      renderNav(); if (entered && currentMod() === null) route();
      else if (entered && currentMod() === m) route();
    },
    onSearch: function (fn, placeholder) {
      searchFn = fn; var s = $('#topSearch'); s.placeholder = placeholder || '검색'; s.value = ''; s.parentNode.hidden = !fn;
    },
    refresh: function () { route(); }
  };
  function renderNav() {
    var cur = parsed().path[0];
    // 12-10 사장님 "홈 버튼 만들어줘" → 오피스앱 첫 화면 (벤더 전산은 오피스앱 '벤더팀' 버튼으로 새 탭에서 열림)
    $('#sideNav').innerHTML = '<a class="nav nav-home" href="' + HOME_URL + '" title="홈 · 오피스앱 첫 화면">' + icon('home') + '<span>홈</span></a>' + GROUPS.map(function (g) {
      var list = mods.filter(function (m) { return (m.group || 'catalog') === g[0] && HIDE_NAV.indexOf(m.id) < 0; }).sort(function (a, b) { return (a.order || 50) - (b.order || 50); });
      if (!list.length) return '';
      return '<div class="sec">' + esc(g[1]) + '</div>' + list.map(function (m) {
        var n = 0; try { n = m.badge ? m.badge() : 0; } catch (e) { n = 0; }
        return '<a class="nav' + (m.routes.indexOf(cur) >= 0 ? ' on' : '') + '" href="#/' + esc(m.routes[0]) + '" title="' + esc(m.title) + '">' + icon(m.icon) +
          '<span>' + esc(m.title) + '</span>' + (n ? '<b class="cnt">' + n + '</b>' : '') + '</a>';
      }).join('');
    }).join('');
  }

  /* ---------- 해시 주소 ---------- */
  function parsed() {
    var h = location.hash.replace(/^#\/?/, ''), q = {}, i = h.indexOf('?');
    if (i >= 0) { new URLSearchParams(h.slice(i + 1)).forEach(function (v, k) { q[k] = v; }); h = h.slice(0, i); }
    return { path: h.split('/').filter(Boolean).map(decodeURIComponent), query: q };
  }
  function currentMod() {
    var p = parsed().path[0];
    return mods.find(function (m) { return m.routes.indexOf(p) >= 0; }) || null;
  }
  var entered = false;
  function route() {
    if (!entered) return;
    var p = parsed(), m = currentMod();
    if (!m) { if (!p.path.length || !mods.some(function (x) { return x.routes.indexOf(p.path[0]) >= 0; })) { if (p.path[0] && MODULES.length && !modsLoaded) return; history.replaceState(null, '', '#/catalog'); p = parsed(); m = currentMod(); } }
    renderNav();
    var mt = $('#mTitle'); if (mt) mt.textContent = m ? m.title : '';
    document.body.classList.remove('m-nav-open');
    OFFICE.onSearch(null);
    var el = $('#view'); el.innerHTML = '';
    window.scrollTo(0, 0);
    if (!m) return;
    try { m.render(el, p); } catch (e) { console.error(e); el.innerHTML = '<div class="card empty"><b>화면을 그리지 못했어요</b>잠시 후 새로고침해 주세요</div>'; }
    hydrate(el);
  }
  window.addEventListener('hashchange', route);
  $('#topSearch').addEventListener('input', function () { if (searchFn) searchFn(this.value.trim().toLowerCase()); });

  /* ---------- 모듈 파일 불러오기 (없으면 조용히 건너뜀) ---------- */
  var modsLoaded = false;
  async function loadModules() {
    await Promise.all(MODULES.map(async function (n) {
      var js = 'mod-' + n + '.js', css = 'mod-' + n + '.css';
      try {
        var r = await fetch(js, { method: 'HEAD', cache: 'no-store' });
        if (!r.ok) return;
        var c = await fetch(css, { method: 'HEAD', cache: 'no-store' }).catch(function () { return null; });
        if (c && c.ok) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = css + '?v=' + Date.now(); document.head.appendChild(l); }
        await new Promise(function (res) { var s = document.createElement('script'); s.src = js + '?v=' + Date.now(); s.onload = s.onerror = res; document.body.appendChild(s); });
      } catch (e) { /* 파일이 없거나 막힘 → 건너뜀 */ }
    }));
    modsLoaded = true;
    if (!currentMod()) route();
  }

  /* ---------- PIN 입장 ---------- */
  hydrate(document);
  var boxes = $$('#gateForm .pin input');
  function gateMsg(t) { var m = $('#gateErr'); m.hidden = !t; m.textContent = t || ''; }
  function gateReset() { boxes.forEach(function (b) { b.value = ''; b.disabled = false; }); boxes[0].focus(); }
  if (!window.BB || !BB.sb) { gateMsg('서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요'); boxes.forEach(function (b) { b.disabled = true; }); return; }
  var sb = OFFICE.sb = BB.sb;
  boxes.forEach(function (inp, i) {
    inp.addEventListener('input', async function () {
      var digits = inp.value.replace(/\D/g, '').split('');      // 붙여넣기 · 자동완성으로 여러 자리가 오면 다음 칸으로 나눔
      inp.value = digits.shift() || '';
      for (var k = i + 1; k < boxes.length && digits.length; k++) boxes[k].value = digits.shift();
      var next = boxes.find(function (b) { return !b.value; });
      if (inp.value) (next || boxes[boxes.length - 1]).focus();
      var pin = boxes.map(function (b) { return b.value; }).join('');
      if (pin.length < 4) return;
      boxes.forEach(function (b) { b.disabled = true; }); gateMsg('');
      try { await BB.login(pin); try { localStorage.setItem('bb_office_pin', pin); } catch (e2) { } enter(); } catch (err) {
        var info = err.info || {};
        gateMsg(info.error === 'locked' ? '여러 번 틀려서 잠겼어요. ' + (info.minutes || 15) + '분 뒤에 다시 해 주세요'
          : info.error === 'wrong' ? 'PIN이 맞지 않아요 (남은 기회 ' + info.left + '번)' : '로그인하지 못했어요. 잠시 후 다시 해 주세요');
        $('#gateForm').classList.add('shake');
        setTimeout(function () { $('#gateForm').classList.remove('shake'); gateReset(); }, 450);
      }
    });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Backspace' && !inp.value && boxes[i - 1]) boxes[i - 1].focus(); });
  });
  // 입장 판단은 관리자 여부만 보고 바로 (문구는 안 기다림) · 세션이 풀렸으면 저장된 PIN 으로 조용히 다시 입장 · 4초 넘게 걸리면 PIN 칸을 보여 줌 (12-14)
  function gateShow() { document.body.classList.remove('gate-wait'); if (!entered) gateReset(); }
  var gateSlow = setTimeout(gateShow, 4000);
  (BB.authReady || BB.ready).then(async function () {
    if (!BB.admin) {
      var saved = ''; try { saved = localStorage.getItem('bb_office_pin') || ''; } catch (e) { }
      if (/^\d{4}$/.test(saved)) { try { await BB.login(saved); } catch (e) { try { localStorage.removeItem('bb_office_pin'); } catch (e2) { } } }
    }
    clearTimeout(gateSlow);
    if (BB.admin) enter(); else gateShow();
  });

  async function enter() {
    if (entered) return;
    $('#gate').remove(); document.body.classList.remove('locked'); $('#app').hidden = false;
    if (localStorage.getItem('office-side-mini') === '1') document.body.classList.add('side-mini');
    sideMode(localStorage.getItem('office-side-mode') || 'auto');
    entered = true;
    if (!location.hash || location.hash === '#' || location.hash === '#/') history.replaceState(null, '', '#/catalog');
    $('#view').innerHTML = '<div class="card empty"><b>불러오는 중…</b></div>';
    await load();
    route();
    loadModules();
  }
  // 왼쪽 메뉴 (12-10 사장님 "마우스오버로 자동 · 수동, 기본은 자동") — 자동: 아이콘만 두고 마우스를 올리면 위로 펼쳐짐(화면을 밀지 않음) · 수동: 접기 단추로 직접
  function sideMode(m) {
    m = m === 'manual' ? 'manual' : 'auto';
    document.body.classList.toggle('side-auto', m === 'auto');
    $('#sideMode').querySelectorAll('[data-m]').forEach(function (b) { b.classList.toggle('on', b.dataset.m === m); });
    try { localStorage.setItem('office-side-mode', m); } catch (e) { }
  }
  // 휴대폰: 맨 위 한 줄(로고 · 지금 화면 이름 · 새로고침 · ☰) — ☰ 를 누르면 메뉴판이 펼쳐짐 (12-10)
  $('#mMenuBtn').addEventListener('click', function () { document.body.classList.toggle('m-nav-open'); });
  $('#mRefresh').addEventListener('click', function () { $('#refreshBtn').click(); });
  $('#sideNav').addEventListener('click', function (e) { if (e.target.closest('a,button')) document.body.classList.remove('m-nav-open'); });
  $('#sideMode').addEventListener('click', function (e) { var b = e.target.closest('[data-m]'); if (b) sideMode(b.dataset.m); });
  $('#sideToggle').addEventListener('click', function () {
    var on = document.body.classList.toggle('side-mini'); localStorage.setItem('office-side-mini', on ? '1' : '0');
  });
  $('#logoutBtn').addEventListener('click', async function () {
    if (!(await confirmBox('로그아웃할까요?', '다시 들어오려면 PIN 을 넣어야 해요.', '로그아웃'))) return;
    try { ['bb_office_pin', 'bb_office_mpin', 'bb_office_me'].forEach(function (k) { localStorage.removeItem(k); }); } catch (e) { }
    await BB.logout(); location.reload();
  });
  $('#refreshBtn').addEventListener('click', async function () { await load(); route(); toast('새로 불러왔어요'); });
  document.addEventListener('click', function (e) {
    var c = e.target.closest('[data-close]'); if (!c) return;
    var d = c.closest('dialog'); if (!d || d.id === 'dlgEdit') return;
    d.close();
  });

  /* =====================================================================
     데이터
     ===================================================================== */
  var S = { sync: null, products: [], brands: [], cats: [], links: [], stats: {}, views: [], props: [], demoLinks: false, demoProducts: false, colsMissing: false };

  async function load() {
    var r = await Promise.all([
      sb.from('cat_products').select('*').order('sort').order('created_at'),
      sb.from('cat_brands').select('id,name').order('sort'),
      sb.from('cat_categories').select('*').order('sort').order('created_at'),
      sb.from('cat_products').select('id,option_rows,popular,ship_fee').limit(1),
      sb.from('cat_links').select('*').is('deleted_at', null).order('created_at', { ascending: false }),
      sb.from('cat_link_stats').select('*'),
      sb.from('cat_link_visits').select('link_id,product_id,created_at').not('product_id', 'is', null).order('created_at', { ascending: false }).limit(10000),
      sb.from('cat_proposals').select('*').order('requested_at', { ascending: false }),
      sb.from('cat_sync_status').select('*').eq('name', 'blogpay').maybeSingle()
    ]);
    [0, 1, 2].forEach(function (i) { if (r[i].error) { console.warn(r[i].error); toast('상품 정보를 다 불러오지 못했어요', true); } });
    S.products = r[0].data || []; S.brands = r[1].data || []; S.cats = r[2].data || [];
    S.colsMissing = isMissingTable(r[3].error);
    S.sync = r[8].error ? null : r[8].data;            // 표가 없거나 기록이 없으면 동기화 줄을 숨김
    if (r[8].error && !isMissingTable(r[8].error)) console.warn(r[8].error);
    var linkErr = r.slice(4, 8).map(function (x) { return x.error; }).filter(Boolean);
    S.demoLinks = linkErr.some(isMissingTable);
    if (!S.demoLinks && linkErr.length) { console.warn(linkErr); toast('링크 정보를 다 불러오지 못했어요', true); }
    banner(S.demoLinks || S.colsMissing ? '데이터 표 준비 중 — 사장님이 SQL 을 실행하면 켜져요 (지금은 예시 데이터)' : '', 'tables');
    if (S.demoLinks) { var d = demoData(); S.links = d.links; S.stats = d.stats; S.views = d.views; S.props = d.props; }
    else {
      S.links = r[4].data || []; S.stats = {}; (r[5].data || []).forEach(function (s) { S.stats[s.link_id] = s; });
      S.views = r[6].data || []; S.props = r[7].data || [];
    }
    S.demoProducts = !S.products.filter(named).length;
    renderNav();
  }
  function named(p) { return (p.name || '').trim(); }
  function demoMode() { return S.demoLinks; }
  function demoNote() { toast('지금은 예시 데이터라 저장되지 않아요 (SQL 실행 뒤 저장돼요)'); }

  /* ---------- 상품 값 도우미 ---------- */
  function opts(p) { return Array.isArray(p.option_rows) ? p.option_rows : []; }
  function nums(a) { return a.filter(function (v) { return v !== null && v !== undefined && v !== '' && !isNaN(v); }).map(Number); }
  function salePrice(p) { if (p.price != null) return p.price; var v = nums(opts(p).map(function (o) { return o.sale_price; })); return v.length ? Math.min.apply(null, v) : null; }
  function listPrice(p) { if (p.list_price != null) return p.list_price; var v = nums(opts(p).map(function (o) { return o.consumer_price; })); return v.length ? Math.max.apply(null, v) : null; }
  function commRange(p) { var v = nums(opts(p).map(function (o) { return o.commission_rate; })); return v.length ? [Math.min.apply(null, v), Math.max.apply(null, v)] : null; }
  function commLabel(p) { var c = commRange(p); if (!c) return ''; return c[0] === c[1] ? '수수료 ' + fmt.pct(c[1]) : '수수료 최대 ' + fmt.pct(c[1]); }
  function soldout(p) { var o = opts(p); return (o.length && o.every(function (x) { return x.soldout; })) || p.stock === 0; }
  function brandOf(p) { if (p.brand) return p.brand; var b = S.brands.find(function (x) { return x.id === p.brand_id; }); return b ? b.name : ''; }
  function isBp(p) { return p.source === 'blogpay'; }
  var BP_TAG = '<span class="badge bp">블로그페이</span>';
  /* 블로그페이 연동 줄 (cat_sync_status · 맥미니가 2분마다). 실패면 빨간 글씨로 message, 15분 넘게 소식 없으면 주황 */
  function syncLine() {
    var x = S.sync; if (!x) return '';
    var min = x.ran_at ? (Date.now() - new Date(x.ran_at)) / 60000 : Infinity;
    var c = x.counts || {}, n = c.products != null ? c.products : (c.goods != null ? c.goods : null);
    if (x.ok === false) return '<div class="sync bad">' + icon('alert') + '<span><b>블로그페이 연동 실패</b> · ' + esc(fmt.ago(x.ran_at)) + (x.message ? ' · ' + esc(x.message) : '') + '</span></div>';
    return '<div class="sync' + (min > 15 ? ' warn' : '') + '"><i class="dot"></i><span>블로그페이 연동 · 마지막 동기화 ' + esc(fmt.ago(x.ran_at)) +
      (n != null ? ' · 상품 ' + esc(n) + '개' : '') + (min > 15 ? ' · 동기화가 멈춘 것 같아요' : '') + '</span></div>';
  }
  function imgOf(p) { return bpImg((p.images || [])[0] || ''); }
  function catalogProducts() { return S.demoProducts ? SAMPLE : S.products.filter(function (p) { return p.visible !== false && named(p); }); }
  function productById(id) { return S.products.find(function (p) { return p.id === id; }) || SAMPLE.find(function (p) { return p.id === id; }); }

  /* 12-10 블로그페이 사진은 브라우저에서 바로 받으면 막힘(403) → 공구 저장소 함수 bp-img 로 대신 받음 */
  var BP_IMG_RE = /^https:\/\/brightbeed\.shop\.blogpay\.co\.kr\/img\//;
  var BP_IMG_FN = 'https://cekwwzyhmlolovyxfmpf.supabase.co/functions/v1/bp-img?u=';
  function bpImg(u) { return u && BP_IMG_RE.test(u) ? BP_IMG_FN + encodeURIComponent(u) : u; }
  document.addEventListener('error', function (e) {   // 다른 곳에서 바로 넣은 블로그페이 사진도 깨지면 한 번 바꿔 끼움
    var t = e.target; if (t && t.tagName === 'IMG' && BP_IMG_RE.test(t.src)) t.src = bpImg(t.src);
  }, true);
  function thumb(p) { var u = bpImg(imgOf(p)); return '<div class="thumb">' + (u ? '<img alt="" loading="lazy" src="' + esc(u) + '">' : icon('image')) + '</div>'; }

  /* 상세 설명: 관리자가 넣은 글. 글만 있으면 줄바꿈, HTML 이면 script · on* 같은 위험한 것만 걷어냄 */
  function safeHtml(s) {
    if (!s) return '';
    if (!/<[a-z]/i.test(s)) return esc(s).replace(/\n/g, '<br>');
    var t = document.createElement('template'); t.innerHTML = s;
    $$('script,iframe,object,embed,style,link,meta,form', t.content).forEach(function (n) { n.remove(); });
    $$('*', t.content).forEach(function (n) {
      [].slice.call(n.attributes).forEach(function (a) {
        if (/^on/i.test(a.name) || (/^(href|src)$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) n.removeAttribute(a.name);
      });
    });
    return t.innerHTML;
  }

  /* =====================================================================
     1) 카탈로그
     ===================================================================== */
  var cat = { q: '', c: '' };
  OFFICE.register({ id: 'catalog', group: 'catalog', order: 1, title: '카탈로그', icon: 'grid', routes: ['catalog'], render: renderCatalog });

  function renderCatalog(el) {
    var list = catalogProducts();
    var cats = S.cats.map(function (c) { return c.name; });
    list.forEach(function (p) { if (p.category && cats.indexOf(p.category) < 0) cats.push(p.category); });
    el.innerHTML =
      '<div class="head"><div><h1>브라이트비드 상품 카탈로그</h1><p>공동구매 진행이 가능한 상품을 확인해 보세요</p></div>' +
      '<div class="acts"><a class="btn" href="#/links"><i data-i="link"></i>링크 관리</a><button class="btn pri" type="button" id="newLink"><i data-i="plus"></i>링크 만들기</button></div></div>' +
      syncLine() +
      (S.demoProducts ? '<div class="notice">' + icon('alert') + '아직 등록된 상품이 없어 예시 상품으로 채운 미리보기예요. 상품 관리에서 상품을 넣으면 바뀌어요.</div>' : '') +
      '<div class="toolbar"><div class="chips" id="catChips"></div><span class="grow"></span><span class="muted small" id="catCount"></span></div>' +
      '<div class="grid" id="catGrid"></div>';
    $('#newLink').onclick = openLinkCreate;
    var chips = [['', '전체', list.length]].concat(cats.map(function (c) { return [c, c, list.filter(function (p) { return p.category === c; }).length]; }).filter(function (c) { return c[2]; }));
    if (cat.c && !chips.some(function (c) { return c[0] === cat.c; })) cat.c = '';
    $('#catChips').innerHTML = chips.map(function (c) { return '<button class="chip' + (c[0] === cat.c ? ' on' : '') + '" type="button" data-c="' + esc(c[0]) + '">' + esc(c[1]) + '<em>' + c[2] + '</em></button>'; }).join('');
    $('#catChips').onclick = function (e) { var b = e.target.closest('[data-c]'); if (!b) return; cat.c = b.dataset.c; $$('.chip', this).forEach(function (x) { x.classList.toggle('on', x === b); }); drawGrid(); };
    OFFICE.onSearch(function (q) { cat.q = q; drawGrid(); }, '상품 이름 · 브랜드 검색');
    cat.q = '';
    function drawGrid() {
      var shown = list.filter(function (p) {
        if (cat.c && p.category !== cat.c) return false;
        if (cat.q && ((p.name || '') + ' ' + brandOf(p) + ' ' + (p.summary || '')).toLowerCase().indexOf(cat.q) < 0) return false;
        return true;
      }).sort(function (a, b) { return (b.popular ? 1 : 0) - (a.popular ? 1 : 0); });
      $('#catCount').textContent = '상품 ' + shown.length + '개';
      $('#catGrid').innerHTML = shown.map(cardHtml).join('') || '<div class="card empty" style="grid-column:1/-1"><b>찾는 상품이 없어요</b>검색어나 카테고리를 바꿔 보세요</div>';
    }
    $('#catGrid').onclick = function (e) { var c = e.target.closest('[data-pid]'); if (c) openProduct(productById(c.dataset.pid)); };
    drawGrid();
  }
  function cardHtml(p) {
    var sp = salePrice(p), lp = listPrice(p), rate = lp && sp && lp > sp ? Math.round((1 - sp / lp) * 100) : 0, so = soldout(p), u = imgOf(p);
    return '<button class="pcard" type="button" data-pid="' + esc(p.id) + '">' +
      '<div class="pimg' + (so ? ' so' : '') + '">' + (u ? '<img alt="" loading="lazy" src="' + esc(u) + '">' : icon('image')) +
      '<div class="tags">' + (p.popular ? '<span class="badge hot">인기</span>' : '') + (p.badge ? '<span class="badge pri">' + esc(p.badge) + '</span>' : '') + (isBp(p) ? BP_TAG : '') + '</div></div>' +
      '<div class="pbody"><span class="br">' + esc(brandOf(p) || ' ') + '</span><span class="nm">' + esc(p.name) + '</span>' +
      '<div class="price">' + (rate ? '<s>' + fmt.won(lp) + '</s>' : '') + '<span>' + (rate ? '<span class="rate">' + rate + '%</span> ' : '') + '<b>' + fmt.won(sp) + '</b></span></div>' +
      (commLabel(p) ? '<span class="comm">' + esc(commLabel(p)) + '</span>' : '') + '</div></button>';
  }

  /* ---------- 상품 상세 창 ---------- */
  function openProduct(p) {
    if (!p) return;
    var imgs = (p.images || []).filter(Boolean), o = opts(p), sp = salePrice(p), lp = listPrice(p);
    var ship = [
      ['배송비', p.ship_fee == null ? '–' : (+p.ship_fee === 0 ? '무료배송' : fmt.won(p.ship_fee))],
      ['무료배송 조건', p.free_ship_over ? fmt.won(p.free_ship_over) + ' 이상 구매 시 무료' : '–'],
      ['단순변심 반품비', p.return_fee == null ? '–' : fmt.won(p.return_fee) + ' (왕복)'],
      ['제주 추가 배송비', p.jeju_fee == null ? '–' : fmt.won(p.jeju_fee)],
      ['도서산간 추가 배송비', p.island_fee == null ? '–' : fmt.won(p.island_fee)]
    ];
    var pts = (Array.isArray(p.points) ? p.points : []).filter(function (x) { return x && (x.title || x.body); });
    var html =
      '<div class="pd"><div class="gal"><div class="main-img" id="pdMain">' + (imgs[0] ? '<img alt="" src="' + esc(imgs[0]) + '">' : icon('image')) + '</div>' +
      (imgs.length > 1 ? '<div class="thumbs">' + imgs.map(function (u, i) { return '<button type="button" class="' + (i ? '' : 'on') + '" data-src="' + esc(u) + '"><img alt="" src="' + esc(u) + '"></button>'; }).join('') + '</div>' : '') + '</div>' +
      '<div><span class="muted small" style="font-weight:700">' + esc(brandOf(p)) + (p.category ? ' · ' + esc(p.category) : '') + '</span>' +
      '<h3>' + esc(p.name) + ' ' + (p.popular ? '<span class="badge hot">인기</span>' : '') + (soldout(p) ? ' <span class="badge bad">품절</span>' : '') + '</h3>' +
      (p.summary ? '<p class="sum">' + esc(p.summary) + '</p>' : '') +
      '<div class="price">' + (lp && lp > sp ? '<s>' + fmt.won(lp) + '</s>' : '') + '<b style="font-size:20px">' + fmt.won(sp) + '</b></div>' +
      (commLabel(p) ? '<span class="comm" style="display:inline-block">' + esc(commLabel(p)) + '</span>' : '') +
      (pts.length ? '<div class="sec-t">요약 포인트</div><ul class="points">' + pts.map(function (x) { return '<li><div><b>' + esc(x.title || '') + '</b><span>' + esc(x.body || '') + '</span></div></li>'; }).join('') + '</ul>' : '') +
      '</div></div>' +
      '<div class="sec-t">옵션별 가격</div>' +
      (o.length ? '<div class="card tbl-wrap"><table class="tbl"><thead><tr><th>옵션</th><th class="r">소비자가</th><th class="r">판매가</th><th class="r">수수료</th><th class="c">품절</th></tr></thead><tbody>' +
        o.map(function (x, i) {
          return '<tr class="' + (x.soldout ? 'so' : '') + '"' + (i >= 5 ? ' data-more hidden' : '') + '><td>' + esc(x.name || '–') + '</td><td class="r num">' + fmt.won(x.consumer_price) + '</td><td class="r num"><b>' + fmt.won(x.sale_price) + '</b></td><td class="r num">' + fmt.pct(x.commission_rate) + '</td><td class="c">' + (x.soldout ? '<span class="badge bad">품절</span>' : '–') + '</td></tr>';
        }).join('') + '</tbody></table></div>' + (o.length > 5 ? '<button class="btn more" type="button" id="optMore">더보기 (' + (o.length - 5) + '개)</button>' : '')
        : '<p class="muted">옵션별 가격이 아직 없어요. 판매가 ' + fmt.won(sp) + ' 기준이에요.</p>') +
      '<div class="sec-t">배송 · 반품</div><div class="kv">' + ship.map(function (k) { return '<div>' + k[0] + '</div><div>' + esc(k[1]) + '</div>'; }).join('') + '</div>' +
      ((p.description_html || (p.detail_images || []).length) ? '<div class="sec-t">상세 설명</div><div class="desc">' + safeHtml(p.description_html) +
        (p.detail_images || []).filter(Boolean).map(function (u) { return '<img alt="" loading="lazy" src="' + esc(u) + '">'; }).join('') + '</div>' : '') +
      '<p class="fine">가격 및 조건은 진행 시점에 따라 변동될 수 있습니다.</p>';
    var b = $('#pdBody'); b.innerHTML = html; b.scrollTop = 0;
    $$('.thumbs button', b).forEach(function (t) { t.onclick = function () { $('#pdMain').innerHTML = '<img alt="" src="' + esc(t.dataset.src) + '">'; $$('.thumbs button', b).forEach(function (x) { x.classList.toggle('on', x === t); }); }; });
    var more = $('#optMore', b);
    if (more) more.onclick = function () {
      var open = more.dataset.open !== '1'; more.dataset.open = open ? '1' : '0';
      $$('[data-more]', b).forEach(function (r) { r.hidden = !open; }); more.textContent = open ? '접기' : '더보기 (' + (o.length - 5) + '개)';
    };
    $('#dlgProduct').showModal();
  }

  /* =====================================================================
     2) 링크 만들기
     ===================================================================== */
  function counterBind(form) {
    $$('[data-cnt]', form).forEach(function (c) {
      var f = form.elements[c.dataset.cnt], max = f.maxLength;
      var upd = function () { c.textContent = f.value.length + '/' + max; }; f.addEventListener('input', upd); upd();
    });
  }
  function openLinkCreate() {
    var f = $('#linkForm'); f.reset(); $('#pubSwitch').setAttribute('aria-checked', 'false'); $('#linkErr').hidden = true;
    counterBind(f); $('#dlgLink').showModal(); f.elements.recipient_name.focus();
  }
  $('#pubSwitch').onclick = function () { this.setAttribute('aria-checked', String(this.getAttribute('aria-checked') !== 'true')); };
  function rateVal(v) {                // 0~100, 소수 둘째 자리까지. 빈칸 = null, 틀리면 undefined
    if (v === '' || v == null) return null;
    var n = Number(v); if (isNaN(n) || n < 0 || n > 100) return undefined;
    return Math.round(n * 100) / 100;
  }
  $('#linkForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var f = this, err = $('#linkErr'), name = f.elements.recipient_name.value.trim();
    var rate = rateVal(f.elements.commission_rate.value);
    err.hidden = true;
    if (!name) { err.hidden = false; err.textContent = '수신자명을 넣어 주세요'; f.elements.recipient_name.focus(); return; }
    if (rate === undefined) { err.hidden = false; err.textContent = '수수료는 0~100 사이 숫자로 넣어 주세요'; return; }
    var row = {
      recipient_name: name.slice(0, 100), manager_name: f.elements.manager_name.value.trim().slice(0, 50) || null,
      manager_phone: f.elements.manager_phone.value.trim().slice(0, 50) || null, commission_rate: rate,
      commission_public: $('#pubSwitch').getAttribute('aria-checked') === 'true', memo: f.elements.memo.value.trim().slice(0, 500) || null
    };
    var btn = $('button[type=submit]', f); btn.disabled = true;
    var link;
    if (demoMode()) {
      link = Object.assign({ id: 'demo-' + Date.now(), token: Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2), blocked: false, hidden_product_ids: [], created_at: new Date().toISOString() }, row);
      S.links.unshift(link); demoNote();
    } else {
      var r = await sb.from('cat_links').insert(row).select().single();
      if (r.error) { btn.disabled = false; console.warn(r.error); err.hidden = false; err.textContent = '링크를 만들지 못했어요: ' + (r.error.message || '알 수 없는 오류'); toast('링크를 만들지 못했어요', true); return; }
      link = r.data; S.links.unshift(link);
    }
    btn.disabled = false;
    $('#dlgLink').close();
    var url = linkUrl(link);
    $('#doneWho').textContent = link.recipient_name + '님에게 아래 링크를 전달하세요';
    $('#doneUrl').value = url; $('#donePreview').href = url + '&preview=1';
    $('#doneCopy').innerHTML = icon('copy') + '복사';
    $('#dlgLinkDone').showModal();
    if (parsed().path[0] === 'links') route();
  });
  $('#doneCopy').onclick = async function () {
    if (await copyText($('#doneUrl').value)) { this.innerHTML = icon('check') + '복사됨'; toast('링크를 복사했어요'); } else toast('복사하지 못했어요. 주소를 길게 눌러 복사해 주세요', true);
  };

  /* =====================================================================
     3) 링크 관리 (링크 / 제안서)
     ===================================================================== */
  OFFICE.register({
    id: 'links', group: 'catalog', order: 2, title: '링크 관리', icon: 'link', routes: ['links'],
    badge: function () { return S.props.filter(function (q) { return q.status === 'pending' && linkAlive(q.link_id); }).length; },
    render: function (el, p) { if (p.path[1] && p.path[2] === 'products') renderLinkProducts(el, p.path[1]); else renderLinks(el, p); }
  });
  function linkAlive(id) { return S.links.some(function (l) { return l.id === id; }); }
  function stat(l) { return S.stats[l.id] || { visit_count: 0, visit_days: 0, viewed_products: 0, visits_7d: 0 }; }

  /* 관심도 기준 (방문 일수 · 열람 상품 수):
     미열람 = 한 번도 안 열어 봄
     높음   = 3일 이상 다시 왔거나, 상품을 5개 이상 열어 봄
     보통   = 2일 이상 왔거나, 상품을 2개 이상 열어 봄
     낮음   = 그 밖 (하루만 와서 상품을 1개 이하로 봄) */
  function interest(l) {
    var s = stat(l), days = +s.visit_days || 0, vp = +s.viewed_products || 0;
    if (!(+s.visit_count) && !vp) return ['n', '미열람'];
    if (days >= 3 || vp >= 5) return ['h', '높음'];
    if (days >= 2 || vp >= 2) return ['m', '보통'];
    return ['l', '낮음'];
  }
  var lk = { q: '', open: {} };

  function renderLinks(el, p) {
    var tab = p.query.tab === 'proposals' ? 'proposals' : 'links';
    var links = S.links, alive = links.filter(function (l) { return !l.blocked; });
    var opened = links.filter(function (l) { return +stat(l).visit_count > 0 || +stat(l).viewed_products > 0; }).length;
    var recent = links.filter(function (l) { return +stat(l).visits_7d > 0; }).length;
    var pend = S.props.filter(function (q) { return q.status === 'pending' && linkAlive(q.link_id); }).length;
    el.innerHTML =
      '<div class="head"><div><a class="back" href="#/catalog">' + icon('chev') + '카탈로그</a><h1>링크 관리</h1><p>수신자별 카탈로그 링크와 제안서 요청을 관리해요</p></div>' +
      '<div class="acts"><button class="btn pri" type="button" id="newLink2"><i data-i="plus"></i>링크 만들기</button></div></div>' +
      '<div class="kpis">' +
      kpi('발급한 링크', links.length, '개', '사용 중 ' + alive.length + '개') +
      kpi('열어본 사람', opened, '명', '열람률 ' + (links.length ? Math.round(opened / links.length * 100) : 0) + '%') +
      kpi('최근 7일 방문한 사람', recent, '명', '지난 7일 동안 한 번 이상') +
      kpi('답변 대기 제안서', pend, '건', pend ? '답변을 기다리고 있어요' : '모두 답했어요') + '</div>' +
      '<div class="tabs"><a class="tab' + (tab === 'links' ? ' on' : '') + '" href="#/links">링크</a><a class="tab' + (tab === 'proposals' ? ' on' : '') + '" href="#/links?tab=proposals">제안서' + (pend ? '<span class="cnt">' + pend + '</span>' : '') + '</a></div>' +
      '<div class="card" id="lkBody"></div>';
    $('#newLink2').onclick = openLinkCreate;
    lk.q = '';
    if (tab === 'links') { OFFICE.onSearch(function (q) { lk.q = q; drawLinks(); }, '수신자명 검색'); drawLinks(); }
    else { OFFICE.onSearch(function (q) { lk.q = q; drawProps(); }, '수신자 · 상품 검색'); drawProps(); }
  }
  function kpi(l, v, unit, s) { return '<div class="card kpi"><div class="l">' + esc(l) + '</div><div class="v num">' + v + '<small>' + unit + '</small></div><div class="s">' + esc(s) + '</div></div>'; }

  function drawLinks() {
    var box = $('#lkBody'); if (!box) return;
    var list = S.links.filter(function (l) { return !lk.q || (l.recipient_name || '').toLowerCase().indexOf(lk.q) >= 0; });
    if (!S.links.length) { box.innerHTML = '<div class="empty"><b>아직 만든 링크가 없어요</b>[링크 만들기]로 수신자 전용 카탈로그 링크를 만들어 보세요</div>'; return; }
    box.innerHTML = '<div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th></th><th>수신자</th><th>담당자</th><th>수수료</th><th>관심도</th><th class="r">방문</th><th class="r">방문 일수</th><th>첫 방문</th><th>마지막 방문</th><th>상태</th><th class="r">관리</th></tr></thead><tbody>' +
      (list.map(linkRow).join('') || '<tr><td colspan="11" class="empty">찾는 수신자가 없어요</td></tr>') + '</tbody></table></div>';
    box.onclick = onLinkClick;
  }
  function linkRow(l) {
    var s = stat(l), lv = interest(l), open = !!lk.open[l.id];
    var tr = '<tr data-id="' + esc(l.id) + '" class="' + (open ? 'open' : '') + (l.blocked ? ' dim' : '') + '">' +
      '<td data-l="" class="tg"><button class="btn ghost sm" type="button" data-act="toggle" aria-label="펼치기">' + icon('right').replace('class="i"', 'class="i caret"') + '</button></td>' +
      '<td class="first"><div class="stack"><b>' + esc(l.recipient_name) + '</b><small>' + esc(fmt.date(l.created_at)) + ' 발급' + (l.memo ? ' · ' + esc(l.memo.slice(0, 24)) + (l.memo.length > 24 ? '…' : '') : '') + '</small></div></td>' +
      '<td data-l="담당자">' + (l.manager_name || l.manager_phone ? esc(l.manager_name || '') + (l.manager_phone ? '<br><small class="muted">' + esc(l.manager_phone) + '</small>' : '') : '<span class="muted">–</span>') + '</td>' +
      '<td data-l="수수료" class="nowrap">' + (l.commission_rate != null ? fmt.pct(l.commission_rate) + ' ' + (l.commission_public ? '<span class="badge ok">공개</span>' : '<span class="badge">비공개</span>') : '<span class="muted">–</span>') + '</td>' +
      '<td data-l="관심도"><span class="lvl ' + lv[0] + '">' + lv[1] + '</span></td>' +
      '<td data-l="방문" class="r num">' + (+s.visit_count || 0) + '회</td>' +
      '<td data-l="방문 일수" class="r num">' + (+s.visit_days || 0) + '일</td>' +
      '<td data-l="첫 방문" class="nowrap">' + fmt.ago(s.first_visit) + '</td>' +
      '<td data-l="마지막 방문" class="nowrap">' + fmt.ago(s.last_visit) + '</td>' +
      '<td data-l="상태">' + (l.blocked ? '<span class="badge bad">차단</span>' : '<span class="badge ok">사용 중</span>') + '</td>' +
      '<td data-l="" class="r"><div class="acts">' +
      '<button class="btn sm" type="button" data-act="copy">' + icon('copy') + '링크 복사</button>' +
      '<a class="btn sm" href="#/links/' + encodeURIComponent(l.id) + '/products">' + icon('box') + '상품 관리</a>' +
      '<button class="btn sm" type="button" data-act="block">' + (l.blocked ? '차단 해제' : '차단') + '</button>' +
      '<button class="btn sm bad" type="button" data-act="del" aria-label="삭제">' + icon('trash') + '</button></div></td></tr>';
    if (open) tr += '<tr class="open"><td colspan="11" class="expand">' + linkDetail(l) + '</td></tr>';
    return tr;
  }
  function linkDetail(l) {
    var by = {};
    S.views.filter(function (v) { return v.link_id === l.id && v.product_id; }).forEach(function (v) {
      var x = by[v.product_id] || (by[v.product_id] = { n: 0, last: v.created_at }); x.n++; if (v.created_at > x.last) x.last = v.created_at;
    });
    var rows = Object.keys(by).map(function (k) { return [k, by[k]]; }).sort(function (a, b) { return b[1].last < a[1].last ? -1 : 1; });
    return '<div class="exp-grid"><div><h4>열람한 상품 (' + rows.length + '개)</h4>' +
      (rows.length ? '<table class="mini"><thead><tr><th>상품</th><th>열람</th><th>마지막 열람</th></tr></thead><tbody>' + rows.map(function (r) {
        var p = productById(r[0]); return '<tr><td>' + esc(p ? p.name : '(지운 상품)') + '</td><td>' + r[1].n + '회</td><td>' + fmt.ago(r[1].last) + '</td></tr>';
      }).join('') + '</tbody></table>' : '<p class="muted small" style="margin:0">아직 열어 본 상품이 없어요</p>') +
      '<p class="muted small" style="margin:10px 0 0;word-break:break-all">' + esc(linkUrl(l)) + '</p></div>' +
      '<div><h4>메모 (관리자만 봐요)</h4><textarea class="input" maxlength="500" data-memo>' + esc(l.memo || '') + '</textarea>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px"><span class="muted small" data-memo-cnt>' + (l.memo || '').length + '/500</span><button class="btn sm pri" type="button" data-act="memo">메모 저장</button></div></div></div>';
  }
  async function saveLink(l, patch) {
    if (demoMode()) { Object.assign(l, patch); demoNote(); return true; }
    var r = await sb.from('cat_links').update(patch).eq('id', l.id).select().single();
    if (r.error) { console.warn(r.error); toast('저장하지 못했어요: ' + (r.error.message || ''), true); return false; }
    Object.assign(l, r.data); return true;
  }
  async function onLinkClick(e) {
    var b = e.target.closest('[data-act]');
    var memo = e.target.closest('[data-memo]');
    if (memo) { memo.oninput = function () { var c = memo.closest('td').querySelector('[data-memo-cnt]'); c.textContent = memo.value.length + '/500'; }; }
    if (!b) return;
    var tr = b.closest('tr'), id = tr.dataset.id || (tr.previousElementSibling && tr.previousElementSibling.dataset.id);
    var l = S.links.find(function (x) { return x.id === id; }); if (!l) return;
    var act = b.dataset.act;
    if (act === 'toggle') { lk.open[id] = !lk.open[id]; drawLinks(); return; }
    if (act === 'copy') {
      if (await copyText(linkUrl(l))) { b.innerHTML = icon('check') + '복사됨'; toast('링크를 복사했어요'); setTimeout(function () { b.innerHTML = icon('copy') + '링크 복사'; }, 1800); }
      else toast('복사하지 못했어요', true);
      return;
    }
    if (act === 'block') {
      var to = !l.blocked;
      if (to && !(await confirmBox(l.recipient_name + '님 링크를 차단할까요?', '차단하면 이 링크로 카탈로그를 열 수 없어요. 언제든 다시 풀 수 있어요.', '차단'))) return;
      if (await saveLink(l, { blocked: to })) { toast(to ? '차단했어요' : '차단을 풀었어요'); drawLinks(); renderNav(); }
      return;
    }
    if (act === 'del') {
      if (!(await confirmBox(l.recipient_name + '님 링크를 삭제할까요?', '삭제하면 목록에서 사라지고 링크도 더는 열리지 않아요.', '삭제'))) return;
      if (await saveLink(l, { deleted_at: new Date().toISOString() })) { S.links = S.links.filter(function (x) { return x !== l; }); toast('삭제했어요'); route(); }
      return;
    }
    if (act === 'memo') {
      var ta = $('[data-memo]', tr); var v = ta.value.trim().slice(0, 500) || null;
      if (await saveLink(l, { memo: v })) { toast('메모를 저장했어요'); drawLinks(); }
    }
  }

  /* ---------- 제안서 ---------- */
  function propStatus(q) {
    if (q.status !== 'answered') return ['warn', '답변 대기'];
    return q.seen_at ? ['ok', '답변 완료'] : ['pri', '답변 도착'];    // 답변 도착 = 보냈지만 수신자가 아직 안 봄
  }
  function hiddenFor(q) { var l = S.links.find(function (x) { return x.id === q.link_id; }); return !!(l && (l.hidden_product_ids || []).indexOf(q.product_id) >= 0); }
  function drawProps() {
    var box = $('#lkBody'); if (!box) return;
    var list = S.props.filter(function (q) { return linkAlive(q.link_id); }).filter(function (q) {
      if (!lk.q) return true; var l = S.links.find(function (x) { return x.id === q.link_id; }), p = productById(q.product_id);
      return ((l ? l.recipient_name : '') + ' ' + (p ? p.name : '')).toLowerCase().indexOf(lk.q) >= 0;
    }).sort(function (a, b) { return (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || (b.requested_at > a.requested_at ? 1 : -1); });
    if (!list.length) { box.innerHTML = '<div class="empty"><b>' + (lk.q ? '찾는 제안서가 없어요' : '아직 들어온 제안서 요청이 없어요') + '</b>수신자가 카탈로그에서 상품별 제안서를 요청하면 여기에 쌓여요</div>'; return; }
    box.innerHTML = '<div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>상태</th><th>수신자</th><th>상품</th><th>요청 시각</th><th class="r">수수료</th><th>조건 메모</th><th class="r"></th></tr></thead><tbody>' +
      list.map(function (q) {
        var l = S.links.find(function (x) { return x.id === q.link_id; }), p = productById(q.product_id), st = propStatus(q), hid = hiddenFor(q);
        return '<tr data-qid="' + esc(q.id) + '"><td data-l="상태"><span class="badge ' + st[0] + '">' + st[1] + '</span></td>' +
          '<td data-l="수신자" class="first"><b>' + esc(l ? l.recipient_name : '–') + '</b></td>' +
          '<td data-l="상품"><div class="cell">' + (p ? thumb(p) : '') + '<div class="stack"><span>' + esc(p ? p.name : '(지운 상품)') + '</span>' + (hid ? '<small style="color:var(--bad)">수신자에게 안 보이는 상품</small>' : '') + '</div></div></td>' +
          '<td data-l="요청 시각" class="nowrap">' + fmt.ago(q.requested_at) + '</td>' +
          '<td data-l="수수료" class="r num">' + (q.commission_rate != null ? fmt.pct(q.commission_rate) : '–') + '</td>' +
          '<td data-l="조건 메모" style="max-width:280px">' + (q.condition_memo ? esc(q.condition_memo) : '<span class="muted">–</span>') + '</td>' +
          '<td data-l="" class="r"><button class="btn sm' + (q.status === 'pending' ? ' pri' : '') + '" type="button" data-answer>' + (q.status === 'pending' ? '답변하기' : '수정') + '</button></td></tr>';
      }).join('') + '</tbody></table></div>';
    box.onclick = function (e) {
      var b = e.target.closest('[data-answer]'); if (!b) return;
      openAnswer(S.props.find(function (q) { return q.id === b.closest('tr').dataset.qid; }));
    };
  }
  var answering = null;
  function openAnswer(q) {
    if (!q) return; answering = q;
    var l = S.links.find(function (x) { return x.id === q.link_id; }), p = productById(q.product_id), f = $('#answerForm');
    f.reset(); $('#answerErr').hidden = true;
    $('#answerTitle').textContent = q.status === 'pending' ? '제안서 답변' : '제안서 답변 수정';
    $('#answerWho').textContent = (l ? l.recipient_name + '님' : '') + ' · ' + (p ? p.name : '(지운 상품)');
    var hid = $('#answerHidden'); hid.hidden = !hiddenFor(q);
    hid.textContent = '(수신자에게 안 보이는 상품 — 답변을 보내도 수신자가 못 봐요)';
    var c = commRange(p || {});
    f.elements.commission_rate.value = q.commission_rate != null ? q.commission_rate : (l && l.commission_rate != null ? l.commission_rate : (c ? c[1] : ''));
    f.elements.condition_memo.value = q.condition_memo || '';
    counterBind(f); $('#dlgAnswer').showModal();
  }
  $('#answerForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var q = answering, f = this, err = $('#answerErr'), rate = rateVal(f.elements.commission_rate.value);
    if (rate === undefined || rate === null) { err.hidden = false; err.textContent = '수수료율을 0~100 사이 숫자로 넣어 주세요'; return; }
    var patch = { commission_rate: rate, condition_memo: f.elements.condition_memo.value.trim().slice(0, 1000) || null, status: 'answered', answered_at: new Date().toISOString(), seen_at: null };
    if (demoMode()) { Object.assign(q, patch); demoNote(); }
    else {
      var r = await sb.from('cat_proposals').update(patch).eq('id', q.id).select().single();
      if (r.error) { console.warn(r.error); err.hidden = false; err.textContent = '보내지 못했어요: ' + (r.error.message || ''); toast('답변을 보내지 못했어요', true); return; }
      Object.assign(q, r.data);
    }
    $('#dlgAnswer').close(); toast('답변을 보냈어요'); route();
  });

  /* =====================================================================
     4) 링크 상품 관리 (#/links/<id>/products)
     ===================================================================== */
  var lp = { q: '', sel: {} };
  function renderLinkProducts(el, id) {
    var l = S.links.find(function (x) { return x.id === id; });
    if (!l) { el.innerHTML = '<div class="card empty"><b>링크를 찾을 수 없어요</b>삭제됐거나 주소가 틀렸어요. <a href="#/links">링크 관리로</a></div>'; return; }
    lp.sel = {}; lp.q = '';
    var all = (S.demoProducts ? SAMPLE : S.products.filter(named));
    el.innerHTML = '<div class="head"><div><a class="back" href="#/links">' + icon('chev') + '링크 관리</a><h1>' + esc(l.recipient_name) + '님 링크 상품 관리</h1>' +
      '<p>숨길 상품을 고르면 이 링크의 카탈로그에서만 안 보여요. 인기 지정은 모든 링크에 함께 적용돼요.</p></div>' +
      '<div class="acts"><button class="btn" type="button" id="lpCsv"><i data-i="down"></i>엑셀 받기</button></div></div>' +
      (S.demoProducts ? '<div class="notice">' + icon('alert') + '등록된 상품이 없어 예시 상품으로 보여 줘요.</div>' : '') +
      '<div class="card"><div class="tbl-foot" style="border-top:0;border-bottom:1px solid var(--line)">' +
      '<label class="sw-line"><input type="checkbox" id="lpAll"> 보이는 상품 전체 고르기</label><span class="grow" style="flex:1"></span>' +
      '<span id="lpSelCnt">0개 고름</span><button class="btn sm" type="button" id="lpHide"><i data-i="ban"></i>숨기기</button><button class="btn sm" type="button" id="lpShow"><i data-i="eye"></i>선택 상품 다시 노출</button></div>' +
      '<div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th style="width:36px"></th><th>상품</th><th>카테고리</th><th>노출 상태</th><th>제안서</th><th class="c">인기</th></tr></thead><tbody id="lpRows"></tbody></table></div></div>';
    OFFICE.onSearch(function (q) { lp.q = q; draw(); }, '상품 이름 검색');
    function hiddenSet() { return l.hidden_product_ids || []; }
    function shownList() { return all.filter(function (p) { return !lp.q || ((p.name || '') + ' ' + brandOf(p)).toLowerCase().indexOf(lp.q) >= 0; }); }
    function draw() {
      var hid = hiddenSet();
      var vis = all.filter(function (p) { return hid.indexOf(p.id) < 0 && p.visible !== false; }).length;
      $('#lpRows').innerHTML = shownList().map(function (p) {
        var h = hid.indexOf(p.id) >= 0, q = S.props.find(function (x) { return x.link_id === l.id && x.product_id === p.id; });
        var st = q ? propStatus(q) : null;
        return '<tr data-pid="' + esc(p.id) + '" class="' + (h ? 'dim' : '') + '"><td data-l="고르기"><input type="checkbox" aria-label="고르기"' + (lp.sel[p.id] ? ' checked' : '') + '></td>' +
          '<td class="first"><div class="cell">' + thumb(p) + '<div class="stack"><b>' + esc(p.name) + '</b><small>' + esc(brandOf(p)) + ' · ' + fmt.won(salePrice(p)) + '</small></div></div></td>' +
          '<td data-l="카테고리">' + (p.category ? '<span class="badge">' + esc(p.category) + '</span>' : '<span class="muted">–</span>') + '</td>' +
          '<td data-l="노출 상태">' + (p.visible === false ? '<span class="badge">카탈로그 비노출</span>' : h ? '<span class="badge bad">숨김</span>' : '<span class="badge ok">노출</span>') + '</td>' +
          '<td data-l="제안서">' + (st ? '<span class="badge ' + st[0] + '">' + st[1] + '</span>' : '<span class="muted">–</span>') + '</td>' +
          '<td data-l="인기" class="c"><button class="switch" type="button" data-pop aria-checked="' + !!p.popular + '" aria-label="인기 상품"></button></td></tr>';
      }).join('') || '<tr><td colspan="6" class="empty">상품이 없어요</td></tr>';
      var n = Object.keys(lp.sel).filter(function (k) { return lp.sel[k]; }).length;
      $('#lpSelCnt').textContent = n + '개 고름 · 이 링크에 보이는 상품 ' + vis + '개';
      var visIds = shownList().filter(function (p) { return hiddenSet().indexOf(p.id) < 0; }).map(function (p) { return p.id; });
      $('#lpAll').checked = visIds.length > 0 && visIds.every(function (k) { return lp.sel[k]; });
    }
    $('#lpRows').onchange = function (e) { if (e.target.type === 'checkbox') { lp.sel[e.target.closest('tr').dataset.pid] = e.target.checked; draw(); } };
    $('#lpRows').onclick = async function (e) {
      var s = e.target.closest('[data-pop]'); if (!s) return;
      var p = productById(s.closest('tr').dataset.pid), to = !p.popular;
      if (S.demoProducts) { p.popular = to; toast('예시 상품이라 저장되지 않아요'); draw(); return; }
      var r = await sb.from('cat_products').update({ popular: to }).eq('id', p.id);
      if (r.error) { console.warn(r.error); toast(isMissingTable(r.error) ? '인기 칸이 아직 없어요 — SQL 실행 뒤 저장돼요' : '인기 지정을 저장하지 못했어요', true); return; }
      p.popular = to; toast(to ? '인기 상품으로 지정했어요' : '인기 지정을 풀었어요'); draw();
    };
    $('#lpAll').onchange = function () {
      var on = this.checked;
      lp.sel = {};
      if (on) shownList().forEach(function (p) { if (hiddenSet().indexOf(p.id) < 0) lp.sel[p.id] = true; });
      draw();
    };
    async function setHidden(next, msg) {
      var remain = all.filter(function (p) { return p.visible !== false && next.indexOf(p.id) < 0; }).length;
      if (!remain) { toast('상품을 1개 이상 남겨 주세요', true); return; }
      if (await saveLink(l, { hidden_product_ids: next })) { lp.sel = {}; toast(msg); draw(); }
    }
    $('#lpHide').onclick = function () {
      var ids = Object.keys(lp.sel).filter(function (k) { return lp.sel[k]; });
      if (!ids.length) { toast('숨길 상품을 골라 주세요'); return; }
      var next = hiddenSet().slice(); ids.forEach(function (k) { if (next.indexOf(k) < 0) next.push(k); });
      setHidden(next, ids.length + '개 상품을 숨겼어요');
    };
    $('#lpShow').onclick = function () {
      var ids = Object.keys(lp.sel).filter(function (k) { return lp.sel[k]; });
      if (!ids.length) { toast('다시 보일 상품을 골라 주세요'); return; }
      setHidden(hiddenSet().filter(function (k) { return ids.indexOf(k) < 0; }), '고른 상품을 다시 보이게 했어요');
    };
    $('#lpCsv').onclick = function () {
      var hid = hiddenSet();
      var rows = [['상품명', '브랜드', '카테고리', '판매가', '소비자가', '수수료', '이 링크 노출', '제안서 상태', '인기']].concat(all.map(function (p) {
        var q = S.props.find(function (x) { return x.link_id === l.id && x.product_id === p.id; });
        var c = commRange(p);
        return [p.name, brandOf(p), p.category || '', salePrice(p) == null ? '' : salePrice(p), listPrice(p) == null ? '' : listPrice(p), c ? (c[0] === c[1] ? c[1] + '%' : c[0] + '~' + c[1] + '%') : '',
          p.visible === false ? '카탈로그 비노출' : hid.indexOf(p.id) >= 0 ? '숨김' : '노출', q ? propStatus(q)[1] : '', p.popular ? '인기' : ''];
      }));
      var d = new Date();
      csv(rows, l.recipient_name.replace(/[\\/:*?"<>|]/g, '') + '_링크상품_' + (d.getMonth() + 1) + (d.getDate() < 10 ? '0' : '') + d.getDate() + '.csv');
    };
    draw();
  }

  /* =====================================================================
     5) 상품 관리
     ===================================================================== */
  OFFICE.register({ id: 'products', group: 'catalog', order: 3, title: '상품 관리', icon: 'box', routes: ['products'], render: renderProducts });
  var pm = { q: '', src: '' };   // src: '' 전체 · 'bp' 블로그페이 · 'own' 직접 등록
  function renderProducts(el) {
    el.innerHTML = '<div class="head"><div><h1>상품 관리</h1><p>카탈로그에 보이는 상품 · 옵션별 가격 · 배송 조건을 고쳐요</p></div>' +
      '<div class="acts"><button class="btn pri" type="button" id="newProd"><i data-i="plus"></i>상품 추가</button></div></div>' +
      syncLine() +
      (S.colsMissing ? '<div class="notice">' + icon('alert') + '옵션별 가격 · 배송 · 인기 칸이 아직 데이터에 없어요. 사장님이 SQL(office-catalog.sql)을 실행하면 저장돼요.</div>' : '') +
      '<div class="m-best-bar" id="pmBest"></div>' +
      '<div class="toolbar"><div class="chips" id="pmSrc"></div></div>' +
      '<div class="card" id="pmBody"></div>';
    var nBp = S.products.filter(isBp).length;
    $('#pmSrc').innerHTML = [['', '전체', S.products.length], ['bp', '블로그페이', nBp], ['own', '직접 등록', S.products.length - nBp]].map(function (c) {
      return '<button class="chip' + (c[0] === pm.src ? ' on' : '') + '" type="button" data-src="' + c[0] + '">' + c[1] + '<em>' + c[2] + '</em></button>';
    }).join('');
    $('#pmSrc').onclick = function (e) { var b = e.target.closest('[data-src]'); if (!b) return; pm.src = b.dataset.src; $$('.chip', this).forEach(function (x) { x.classList.toggle('on', x === b); }); draw(); };
    $('#newProd').onclick = function () { openEdit(null); };
    OFFICE.onSearch(function (q) { pm.q = q; draw(); }, '상품 이름 · 브랜드 검색');
    pm.q = '';
    function draw() {
      var list = S.products.filter(function (p) {
        if (pm.src === 'bp' && !isBp(p)) return false;
        if (pm.src === 'own' && isBp(p)) return false;
        return !pm.q || ((p.name || '') + ' ' + brandOf(p)).toLowerCase().indexOf(pm.q) >= 0;
      });
      if (!S.products.length) { $('#pmBody').innerHTML = '<div class="empty"><b>아직 상품이 없어요</b>[상품 추가]로 첫 상품을 넣어 주세요</div>'; return; }
      $('#pmBody').innerHTML = '<div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>상품</th><th>카테고리</th><th class="r">판매가</th><th class="r">옵션</th><th>수수료</th><th class="c">BEST</th><th class="c">인기</th><th class="c">노출</th><th class="r"></th></tr></thead><tbody>' +
        (list.map(function (p) {
          return '<tr data-pid="' + esc(p.id) + '"' + (p.visible === false ? ' class="dim"' : '') + '><td class="first"><div class="cell">' + thumb(p) + '<div class="stack"><b>' + esc(p.name || '(이름 없음)') + '</b><small>' + (isBp(p) ? BP_TAG + ' ' : '') + esc(brandOf(p)) + '</small></div></div></td>' +
            '<td data-l="카테고리">' + (p.category ? '<span class="badge">' + esc(p.category) + '</span>' : '<span class="muted">–</span>') + '</td>' +
            '<td data-l="판매가" class="r num">' + fmt.won(salePrice(p)) + '</td>' +
            '<td data-l="옵션" class="r num">' + opts(p).length + '개</td>' +
            '<td data-l="수수료">' + (commLabel(p) ? esc(commLabel(p).replace('수수료 ', '')) : '<span class="muted">–</span>') + '</td>' +
            '<td data-l="BEST" class="c"><select class="input sm m-best-sel' + (p.best_rank ? ' on' : '') + '" data-best aria-label="BEST 순위"><option value="">–</option>' + [1, 2, 3].map(function (n) { return '<option value="' + n + '"' + (p.best_rank === n ? ' selected' : '') + '>BEST ' + n + '</option>'; }).join('') + '</select></td>' +
            '<td data-l="인기" class="c">' + (p.popular ? '<span class="badge hot">인기</span>' : '<span class="muted">–</span>') + '</td>' +
            '<td data-l="노출" class="c">' + (p.visible === false ? '<span class="badge">숨김</span>' : '<span class="badge ok">노출</span>') + '</td>' +
            '<td data-l="" class="r"><div class="acts"><button class="btn sm" type="button" data-view>' + icon('eye') + '보기</button><button class="btn sm pri" type="button" data-edit>' + icon('edit') + '수정</button></div></td></tr>';
        }).join('') || '<tr><td colspan="9" class="empty">찾는 상품이 없어요</td></tr>') + '</tbody></table></div>';
      drawBest();
    }
    /* BEST 1·2·3 — 공구 사이트 첫 화면 맨 위 3칸 (12-10 사장님 "직원이 수정 가능하게"). 비워 두면 공구 신청 많은 순으로 자동 */
    function drawBest() {
      var box = $('#pmBest'); if (!box) return;
      box.innerHTML = '<b>사이트 BEST</b>' + [1, 2, 3].map(function (n) {
        var p = S.products.find(function (x) { return x.best_rank === n; });
        return '<span class="m-best-chip' + (p ? ' on' : '') + '"><em>' + n + '</em><span>' + (p ? esc(p.name) : '자동') + '</span></span>';
      }).join('') + '<small class="muted">아래 BEST 칸에서 고르면 바로 사이트에 반영돼요 · 비운 자리는 공구 신청 많은 순으로 채워져요</small>';
    }
    $('#pmBody').onchange = async function (e) {
      var sel = e.target.closest('[data-best]'); if (!sel) return;
      var p = productById(sel.closest('tr').dataset.pid), rank = sel.value ? +sel.value : null;
      if (demoMode()) { toast('예시 상품이라 저장되지 않아요'); return; }
      sel.disabled = true;
      var other = rank && S.products.find(function (x) { return x.best_rank === rank && x.id !== p.id; });
      if (other) {   // 같은 순위는 하나만 (DB 고유 칸) — 먼저 원래 자리 비움
        var c1 = await sb.from('cat_products').update({ best_rank: null }).eq('id', other.id);
        if (c1.error) { console.warn(c1.error); toast('BEST 를 바꾸지 못했어요', true); draw(); return; }
        other.best_rank = null;
      }
      var r = await sb.from('cat_products').update({ best_rank: rank }).eq('id', p.id);
      if (r.error) { console.warn(r.error); toast('BEST 를 바꾸지 못했어요', true); draw(); return; }
      p.best_rank = rank;
      if (rank && p.visible === false) toast('BEST ' + rank + ' 로 정했어요 — 숨김 상품이라 사이트엔 안 나와요', true);
      else toast(rank ? 'BEST ' + rank + ' 로 정했어요' : 'BEST 에서 뺐어요 (자동으로 채워져요)');
      draw();
    };
    $('#pmBody').onclick = function (e) {
      var tr = e.target.closest('tr[data-pid]'); if (!tr) return;
      var p = productById(tr.dataset.pid);
      if (e.target.closest('[data-edit]')) openEdit(p); else if (e.target.closest('[data-view]')) openProduct(p);
    };
    draw();
  }

  /* ---------- 상품 편집 창 ---------- */
  var ed = { p: null, imgs: [], dirty: false, sw: {} };
  function setDirty(v) { ed.dirty = v; $('#editDirty').hidden = !v; }
  function optRowHtml(o) {
    o = o || {};
    return '<tr><td><input class="input" data-o="name" maxlength="100" value="' + esc(o.name || '') + '" placeholder="예: 50ml 단품"></td>' +
      '<td><input class="input" data-o="consumer_price" type="number" min="0" value="' + esc(o.consumer_price == null ? '' : o.consumer_price) + '"></td>' +
      '<td><input class="input" data-o="sale_price" type="number" min="0" value="' + esc(o.sale_price == null ? '' : o.sale_price) + '"></td>' +
      '<td><input class="input" data-o="commission_rate" type="number" min="0" max="100" step="0.01" value="' + esc(o.commission_rate == null ? '' : o.commission_rate) + '"></td>' +
      '<td style="text-align:center"><input type="checkbox" data-o="soldout"' + (o.soldout ? ' checked' : '') + ' aria-label="품절"></td>' +
      '<td><button class="x" type="button" data-odel aria-label="줄 삭제">' + icon('trash') + '</button></td></tr>';
  }
  function drawImgs() {
    var box = $('#editImgs');
    box.innerHTML = ed.imgs.map(function (u, i) { return '<div class="it"><img alt="" src="' + esc(u) + '"><button type="button" data-i="' + i + '" aria-label="사진 빼기">' + icon('x') + '</button></div>'; }).join('') +
      '<label class="add">' + icon('plus') + '<input type="file" accept="image/*" multiple hidden></label>';
    $('input', box).onchange = async function () {
      for (var i = 0; i < this.files.length; i++) {
        toast('사진 올리는 중…');
        try { ed.imgs.push(await BB.upload(this.files[i], 'products')); setDirty(true); } catch (err) { console.warn(err); toast('사진을 올리지 못했어요', true); }
      }
      drawImgs();
    };
    $$('.it button', box).forEach(function (b) { b.onclick = function () { ed.imgs.splice(+b.dataset.i, 1); setDirty(true); drawImgs(); }; });
  }
  function openEdit(p) {
    ed.p = p; ed.imgs = p ? (p.images || []).slice() : [];
    var f = $('#editForm'); f.reset(); $('#editErr').hidden = true;
    $('#editTitle').textContent = p ? '상품 수정' : '상품 추가';
    $('#editBrand').innerHTML = '<option value="">브랜드 없음</option>' + S.brands.map(function (b) { return '<option value="' + esc(b.id) + '">' + esc(b.name || '(이름 없음)') + '</option>'; }).join('');
    $('#catList').innerHTML = S.cats.map(function (c) { return '<option value="' + esc(c.name) + '">'; }).join('');
    var v = p || {};
    ['brand_id', 'category', 'name', 'summary', 'price', 'list_price', 'badge', 'ship_fee', 'free_ship_over', 'return_fee', 'jeju_fee', 'island_fee', 'description_html'].forEach(function (k) {
      f.elements[k].value = v[k] == null ? '' : v[k];
    });
    f.elements.points.value = (Array.isArray(v.points) ? v.points : []).map(function (x) { return (x.title || '') + (x.body ? ' | ' + x.body : ''); }).join('\n');
    $('[data-sw="popular"]', f).setAttribute('aria-checked', String(!!v.popular));
    $('[data-sw="visible"]', f).setAttribute('aria-checked', String(v.visible !== false));
    $('#optRows').innerHTML = opts(v).map(optRowHtml).join('');
    var bp = !!(p && isBp(p));
    $('#editBpNote').hidden = !bp; $$('#editForm [data-bp]').forEach(function (el) { el.hidden = !bp; });
    drawImgs(); setDirty(false);
    $('#dlgEdit').showModal();
  }
  $('#editForm').addEventListener('input', function () { setDirty(true); });
  $('#editForm').addEventListener('change', function () { setDirty(true); });
  $$('#editForm [data-sw]').forEach(function (s) { s.onclick = function () { s.setAttribute('aria-checked', String(s.getAttribute('aria-checked') !== 'true')); setDirty(true); }; });
  $('#optAdd').onclick = function () { $('#optRows').insertAdjacentHTML('beforeend', optRowHtml()); setDirty(true); $('#optRows tr:last-child input').focus(); };
  $('#optRows').onclick = function (e) { var d = e.target.closest('[data-odel]'); if (d) { d.closest('tr').remove(); setDirty(true); } };
  async function closeEdit() {
    if (ed.dirty && !(await confirmBox('저장하지 않고 닫을까요?', '고친 내용이 사라져요.', '닫기'))) return;
    setDirty(false); $('#dlgEdit').close();
  }
  $$('#dlgEdit [data-close]').forEach(function (b) { b.addEventListener('click', closeEdit); });
  $('#dlgEdit').addEventListener('cancel', function (e) { if (ed.dirty) { e.preventDefault(); closeEdit(); } });
  window.addEventListener('beforeunload', function (e) { if (ed.dirty) { e.preventDefault(); e.returnValue = ''; } });

  function intOrNull(v) { if (v === '' || v == null) return null; var n = Math.round(Number(v)); return isNaN(n) || n < 0 ? undefined : n; }
  $('#editForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var f = this, err = $('#editErr'), bad = function (m) { err.hidden = false; err.textContent = m; toast(m, true); };
    err.hidden = true;
    var name = f.elements.name.value.trim();
    if (!name) { bad('상품명을 넣어 주세요'); f.elements.name.focus(); return; }
    var row = {
      name: name, summary: f.elements.summary.value.trim() || null, category: f.elements.category.value.trim() || null,
      brand_id: f.elements.brand_id.value || null, badge: f.elements.badge.value.trim() || null, images: ed.imgs,
      description_html: f.elements.description_html.value.trim() || null,
      popular: $('[data-sw="popular"]', f).getAttribute('aria-checked') === 'true',
      visible: $('[data-sw="visible"]', f).getAttribute('aria-checked') === 'true',
      points: f.elements.points.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean).map(function (s) {
        var i = s.indexOf('|'); return i < 0 ? { title: s, body: '' } : { title: s.slice(0, i).trim(), body: s.slice(i + 1).trim() };
      })
    };
    var numErr = null;
    ['price', 'list_price', 'ship_fee', 'free_ship_over', 'return_fee', 'jeju_fee', 'island_fee'].forEach(function (k) {
      var v = intOrNull(f.elements[k].value); if (v === undefined) numErr = k; row[k] = v;
    });
    if (numErr) { bad('금액 칸에는 0 이상 숫자만 넣어 주세요'); f.elements[numErr].focus(); return; }
    var optErr = null;
    row.option_rows = $$('#optRows tr').map(function (tr) {
      var g = function (k) { return $('[data-o="' + k + '"]', tr); };
      var o = { name: g('name').value.trim(), consumer_price: intOrNull(g('consumer_price').value), sale_price: intOrNull(g('sale_price').value), commission_rate: rateVal(g('commission_rate').value), soldout: g('soldout').checked };
      if (o.consumer_price === undefined || o.sale_price === undefined || o.commission_rate === undefined) optErr = '옵션 가격은 0 이상 숫자, 수수료는 0~100 으로 넣어 주세요';
      return o;
    }).filter(function (o) { return o.name || o.sale_price != null || o.consumer_price != null; });
    if (row.option_rows.some(function (o) { return !o.name; })) optErr = optErr || '옵션 이름이 빈 줄이 있어요';
    if (optErr) { bad(optErr); return; }
    var btn = $('button[type=submit]', f); btn.disabled = true;
    var r = ed.p ? await sb.from('cat_products').update(row).eq('id', ed.p.id).select().single()
      : await sb.from('cat_products').insert(Object.assign({ sort: S.products.length + 1 }, row)).select().single();
    btn.disabled = false;
    if (r.error) {
      console.warn(r.error);
      bad(isMissingTable(r.error) ? '저장하지 못했어요 — 새 칸(옵션별 가격 · 배송 · 인기)이 아직 데이터에 없어요. 사장님이 SQL 을 실행하면 저장돼요'
        : '저장하지 못했어요: ' + (r.error.message || '알 수 없는 오류'));
      return;
    }
    if (row.category && !S.cats.some(function (c) { return c.name === row.category; })) {
      var c = await sb.from('cat_categories').insert({ name: row.category, sort: S.cats.length + 1 }).select().single();
      if (!c.error && c.data) S.cats.push(c.data);
    }
    if (ed.p) Object.assign(ed.p, r.data); else S.products.push(r.data);
    S.demoProducts = !S.products.filter(named).length;
    setDirty(false); $('#dlgEdit').close(); toast('저장했어요'); route();
  });

  /* =====================================================================
     예시 데이터 (상품이 없거나 표가 아직 없을 때 미리보기용 · 저장 안 됨)
     ===================================================================== */
  var SAMPLE = [
    { id: 'ex-1', name: '패딩 여권케이스 퀼팅 리본 여행파우치', brand: '브라이트비드', category: '파우치·잡화', price: 12900, list_price: 15900, popular: true, badge: 'BEST',
      summary: '폭신한 퀼팅에 리본 포인트, 여권 · 카드 수납 여행 파우치',
      points: [{ title: '폭신한 퀼팅 패딩', body: '여권과 카드를 흠집 없이 보관해요.' }, { title: '리본 포인트', body: '가방에 걸어도 예쁜 디자인이에요.' }],
      option_rows: [{ name: '실버', consumer_price: 15900, sale_price: 12900, commission_rate: 20 }, { name: '블랙', consumer_price: 15900, sale_price: 12900, commission_rate: 20 }, { name: '핑크', consumer_price: 15900, sale_price: 12900, commission_rate: 20, soldout: true }],
      ship_fee: 3000, free_ship_over: 30000, return_fee: 6000, jeju_fee: 3000, island_fee: 5000, description_html: '여행 갈 때 하나씩 꼭 사는 여권케이스예요.\n가방에 걸 수 있는 리본 고리가 달려 있어요.' },
    { id: 'ex-2', name: '데일리 써지컬 레이어드 목걸이', brand: '식스에이', category: '주얼리', price: 19800, list_price: 29000, popular: true,
      summary: '물에 강한 써지컬 스틸, 매일 하기 좋은 얇은 체인',
      option_rows: [{ name: '골드 40cm', consumer_price: 29000, sale_price: 19800, commission_rate: 25 }, { name: '골드 45cm', consumer_price: 29000, sale_price: 19800, commission_rate: 25 }, { name: '실버 40cm', consumer_price: 29000, sale_price: 19800, commission_rate: 22 }, { name: '실버 45cm', consumer_price: 29000, sale_price: 19800, commission_rate: 22 }, { name: '로즈골드 40cm', consumer_price: 29000, sale_price: 19800, commission_rate: 22 }, { name: '로즈골드 45cm', consumer_price: 29000, sale_price: 21800, commission_rate: 22 }],
      ship_fee: 0, return_fee: 7000, jeju_fee: 3000, island_fee: 5000 },
    { id: 'ex-3', name: '빈티지 레더 미니 크로스백', brand: '코페리', category: '가방', price: 49000, list_price: 69000,
      summary: '가벼운 소가죽, 휴대폰 · 지갑이 쏙 들어가는 크기',
      option_rows: [{ name: '브라운', consumer_price: 69000, sale_price: 49000, commission_rate: 15 }, { name: '블랙', consumer_price: 69000, sale_price: 49000, commission_rate: 15 }],
      ship_fee: 0, return_fee: 7500 },
    { id: 'ex-4', name: '실버 925 볼드 링', brand: '아페티', category: '주얼리', price: 32000, list_price: 39000,
      option_rows: [{ name: '9호', consumer_price: 39000, sale_price: 32000, commission_rate: 18 }, { name: '11호', consumer_price: 39000, sale_price: 32000, commission_rate: 18 }, { name: '13호', consumer_price: 39000, sale_price: 32000, commission_rate: 18, soldout: true }],
      ship_fee: 3000, free_ship_over: 50000, return_fee: 6000 },
    { id: 'ex-5', name: '고속 충전 케이블 180도 회전', brand: '브라이트비드', category: '디지털', price: 9900, list_price: 14900,
      option_rows: [{ name: 'C to C 1m', consumer_price: 14900, sale_price: 9900, commission_rate: 30 }, { name: 'C to 8핀 1m', consumer_price: 14900, sale_price: 9900, commission_rate: 30 }],
      ship_fee: 3000, free_ship_over: 20000, return_fee: 6000 },
    { id: 'ex-6', name: '코튼 니트 헤어 스크런치 3종', brand: '코즈미', category: '파우치·잡화', price: 8900, list_price: 12000, stock: 0,
      option_rows: [{ name: '베이지 세트', consumer_price: 12000, sale_price: 8900, commission_rate: 25, soldout: true }],
      ship_fee: 3000, return_fee: 6000 }
  ];
  function demoData() {
    var now = Date.now(), ago = function (min) { return new Date(now - min * 60000).toISOString(); };
    var pid = function (i) { var real = S.products.filter(named); return real.length ? real[i % real.length].id : SAMPLE[i % SAMPLE.length].id; };
    var links = [
      { id: 'demo-a', token: 'exampletoken01', recipient_name: '김하늘 (인스타 @haneul.daily)', manager_name: '전수빈', manager_phone: '010-0000-0000', commission_rate: 20, commission_public: true, memo: '여행 · 잡화 위주로 관심', blocked: false, hidden_product_ids: [pid(4)], created_at: ago(60 * 24 * 6) },
      { id: 'demo-b', token: 'exampletoken02', recipient_name: '주식회사 데일리픽', manager_name: '지희선', manager_phone: '', commission_rate: 15, commission_public: false, memo: '', blocked: false, hidden_product_ids: [], created_at: ago(60 * 24 * 3) },
      { id: 'demo-c', token: 'exampletoken03', recipient_name: '이서연 (블로그)', manager_name: '', manager_phone: '', commission_rate: null, commission_public: false, memo: null, blocked: false, hidden_product_ids: [], created_at: ago(60 * 26) },
      { id: 'demo-d', token: 'exampletoken04', recipient_name: '박지민 (유튜브)', manager_name: '전수빈', manager_phone: '', commission_rate: 25, commission_public: true, memo: '연락 끊김', blocked: true, hidden_product_ids: [], created_at: ago(60 * 24 * 12) }
    ];
    var stats = {
      'demo-a': { visit_count: 9, visit_days: 4, viewed_products: 5, visits_7d: 6, first_visit: ago(60 * 24 * 5), last_visit: ago(14) },
      'demo-b': { visit_count: 2, visit_days: 2, viewed_products: 2, visits_7d: 2, first_visit: ago(60 * 24 * 2), last_visit: ago(60 * 5) },
      'demo-c': { visit_count: 0, visit_days: 0, viewed_products: 0, visits_7d: 0 },
      'demo-d': { visit_count: 1, visit_days: 1, viewed_products: 1, visits_7d: 0, first_visit: ago(60 * 24 * 11), last_visit: ago(60 * 24 * 11) }
    };
    var views = [];
    [[0, 3, 14], [1, 2, 40], [2, 1, 300], [3, 1, 900], [4, 2, 1500]].forEach(function (v) { for (var i = 0; i < v[1]; i++) views.push({ link_id: 'demo-a', product_id: pid(v[0]), created_at: ago(v[2] + i * 60) }); });
    views.push({ link_id: 'demo-b', product_id: pid(1), created_at: ago(300) }, { link_id: 'demo-b', product_id: pid(2), created_at: ago(320) }, { link_id: 'demo-d', product_id: pid(0), created_at: ago(60 * 24 * 11) });
    var props = [
      { id: 'dq-1', link_id: 'demo-a', product_id: pid(0), status: 'pending', requested_at: ago(25) },
      { id: 'dq-2', link_id: 'demo-a', product_id: pid(4), status: 'pending', requested_at: ago(90) },
      { id: 'dq-3', link_id: 'demo-b', product_id: pid(1), status: 'answered', commission_rate: 18, condition_memo: '공구 기간 7일 · 최소 30개', requested_at: ago(60 * 30), answered_at: ago(60 * 20), seen_at: null },
      { id: 'dq-4', link_id: 'demo-b', product_id: pid(2), status: 'answered', commission_rate: 15, condition_memo: '무료배송 포함', requested_at: ago(60 * 40), answered_at: ago(60 * 35), seen_at: ago(60 * 10) }
    ];
    return { links: links, stats: stats, views: views, props: props };
  }
})();
