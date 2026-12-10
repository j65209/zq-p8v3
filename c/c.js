/* 브라이트비드 상품 카탈로그 (수신자용) — /c/?t=<토큰>[&preview=1]
   로그인 없이 토큰 RPC 만 쓴다: cat_link_open · cat_link_view_product · cat_link_request_proposal (supabase/office-catalog.sql)
   ?t=demo 는 실제 호출 없이 예시 데이터로 보여 주는 시연 모드. */
(function () {
  'use strict';

  var qs = new URLSearchParams(location.search);
  var TOKEN = (qs.get('t') || '').trim();
  var PREVIEW = qs.get('preview') === '1';
  var DEMO = TOKEN === 'demo';

  var S = { link: null, products: [], props: {}, cat: '전체', q: '', open: null };
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- 도움 함수 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(v) { return v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Number(v); }
  function won(v) { var n = num(v); return n === null ? '' : n.toLocaleString('ko-KR') + '원'; }
  function pct(v) { var n = num(v); return n === null ? '' : (Math.round(n * 100) / 100) + '%'; }
  function feeText(v) { var n = num(v); return n === null ? '없음' : n === 0 ? '무료' : won(n); }
  function overText(v) { var n = num(v); return n === null ? '없음' : n === 0 ? '무료' : won(n) + ' 이상'; }
  function safeUrl(u) { u = String(u || '').trim(); return /^(https?:|data:image\/|\/|\.\.?\/)/i.test(u) ? u : ''; }

  function sid() {
    var k = 'bb-c-sid', v = '';
    try { v = localStorage.getItem(k) || ''; } catch (e) { /* 저장소가 막힌 브라우저 */ }
    if (!v) {
      v = (window.crypto && crypto.randomUUID) ? crypto.randomUUID().replace(/-/g, '') : (Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
      try { localStorage.setItem(k, v); } catch (e) { /* 그냥 이번 방문용 */ }
    }
    return v;
  }
  var SID = sid();

  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, 2400);
  }

  // 상세 설명 HTML 안전하게: 스크립트 · 위험 태그 · on* 속성 · javascript: 주소 제거
  function cleanHtml(html) {
    var tpl = document.createElement('template');
    tpl.innerHTML = String(html || '');
    var bad = 'script,style,iframe,object,embed,link,meta,base,form,input,button,textarea,select,frame,frameset,svg,math,noscript,template';
    Array.prototype.forEach.call(tpl.content.querySelectorAll(bad), function (n) { n.remove(); });
    Array.prototype.forEach.call(tpl.content.querySelectorAll('*'), function (el) {
      Array.prototype.slice.call(el.attributes).forEach(function (a) {
        var n = a.name.toLowerCase(), v = a.value;
        if (n.indexOf('on') === 0 || n === 'style' && /expression|url\s*\(/i.test(v) || n === 'srcdoc' || n === 'formaction') { el.removeAttribute(a.name); return; }
        if ((n === 'href' || n === 'src' || n === 'xlink:href' || n === 'action' || n === 'poster') && /^\s*(javascript|vbscript|data:(?!image\/))/i.test(v.replace(/[\s\u0000-\u001f]/g, ''))) el.removeAttribute(a.name);
      });
      if (el.tagName === 'A') { el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer'); }
      if (el.tagName === 'IMG') { el.setAttribute('loading', 'lazy'); el.removeAttribute('width'); el.removeAttribute('height'); }
    });
    return tpl.innerHTML;
  }

  /* ---------- 데이터 ---------- */
  function rpc(name, args) {
    if (!window.BB || !window.BB.sb) return Promise.reject(new Error('연결 준비 안 됨'));
    return window.BB.sb.rpc(name, args).then(function (r) { if (r.error) throw r.error; return r.data; });
  }

  function load() {
    show('skel');
    var p = DEMO ? new Promise(function (ok) { setTimeout(function () { ok(demoData()); }, 250); })
      : rpc('cat_link_open', { p_token: TOKEN, p_sid: SID, p_preview: PREVIEW });
    p.then(function (d) {
      if (!d || d.error) { fail('invalid'); return; }
      S.link = d.link || {};
      S.products = Array.isArray(d.products) ? d.products : [];
      S.props = {};
      (d.proposals || []).forEach(function (q) { S.props[q.product_id] = q; });
      renderCatalog();
      show('catalog');
      var m = /^#p=(.+)$/.exec(location.hash);
      if (m) openProduct(decodeURIComponent(m[1]), true);
    }).catch(function (e) { console.warn('[카탈로그] 불러오기 실패', e); fail('error'); });
  }

  function show(which) {
    $('skel').hidden = which !== 'skel';
    $('catalog').hidden = which !== 'catalog';
    $('stateBox').hidden = which !== 'state';
  }

  var ICO_LOCK = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  var ICO_WARN = '<svg viewBox="0 0 24 24"><path d="M12 8v5M12 16.5v.5"/><circle cx="12" cy="12" r="9"/></svg>';
  function fail(kind) {
    if (kind === 'invalid') {
      $('stateIco').innerHTML = ICO_LOCK;
      $('stateTitle').textContent = '링크를 열 수 없어요';
      $('stateSub').textContent = '만료되었거나 차단된 링크예요.';
      $('retryBtn').hidden = true;
    } else {
      $('stateIco').innerHTML = ICO_WARN;
      $('stateTitle').textContent = '카탈로그를 불러오지 못했어요';
      $('stateSub').textContent = '잠시 후 다시 시도해 주세요.';
      $('retryBtn').hidden = false;
    }
    show('state');
  }

  /* ---------- 목록 ---------- */
  function isSold(p) {
    var rows = Array.isArray(p.option_rows) ? p.option_rows : [];
    return rows.length > 0 && rows.every(function (o) { return o && o.soldout; });
  }
  function priceHtml(price, list) {
    var a = num(price), b = num(list), h = '';
    if (b !== null && a !== null && b > a) {
      h += '<del>' + won(b) + '</del><span class="pct">' + Math.floor((b - a) / b * 100) + '%</span>';
    }
    if (a !== null) h += '<span class="now">' + won(a) + '</span>';
    return h ? '<div class="price-row">' + h + '</div>' : '';
  }
  function badgesHtml(p) {
    var h = '', q = S.props[p.id];
    if (p.popular) h += '<span class="badge hot">인기</span>';
    if (q && q.status === 'answered') h += '<span class="badge ok">제안서 도착</span>';
    else if (q && q.status === 'pending') h += '<span class="badge wait">제안서 요청함</span>';
    return h;
  }
  function firstImg(p) {
    var imgs = (p.images || []).map(safeUrl).filter(Boolean);
    return imgs[0] || '';
  }

  function renderCatalog() {
    var L = S.link;
    var who = (L.recipient_name || '').trim();
    $('heroTitle').innerHTML = who ? '<b>' + esc(who) + '님</b>을 위해 준비한<br>공동구매 상품이에요' : '공동구매 상품을<br>준비했어요';
    document.title = '브라이트비드 상품 카탈로그' + (who ? ' · ' + who + '님' : '');

    var rate = num(L.commission_rate);
    $('commissionPill').hidden = rate === null;
    if (rate !== null) $('commissionPill').innerHTML = '<small>공구 수수료</small>수수료 ' + esc(pct(rate));

    var mn = (L.manager_name || '').trim(), mp = (L.manager_phone || '').trim();
    $('managerCard').hidden = !mn && !mp;
    if (mn || mp) {
      $('managerCard').innerHTML = '<div class="av">' + esc((mn || '담')[0]) + '</div><div><div class="lbl">담당자</div>' +
        (mn ? '<div class="nm">' + esc(mn) + '</div>' : '') +
        (mp ? '<a href="tel:' + esc(mp.replace(/[^0-9+]/g, '')) + '">' + esc(mp) + '</a>' : '') + '</div>';
    }

    var cats = [];
    S.products.forEach(function (p) { var c = (p.category || '').trim(); if (c && cats.indexOf(c) < 0) cats.push(c); });
    if (cats.indexOf(S.cat) < 0) S.cat = '전체';
    $('chips').innerHTML = ['전체'].concat(cats).map(function (c) {
      return '<button class="chip' + (c === S.cat ? ' on' : '') + '" role="tab" aria-selected="' + (c === S.cat) + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>';
    }).join('');
    $('chips').hidden = cats.length === 0;
    renderGrid();
  }

  function renderGrid() {
    var q = S.q.toLowerCase();
    var list = S.products.filter(function (p) {
      if (S.cat !== '전체' && (p.category || '').trim() !== S.cat) return false;
      if (!q) return true;
      return [p.name, p.brand, p.summary, p.category].join(' ').toLowerCase().indexOf(q) >= 0;
    });
    $('count').innerHTML = '상품 <b>' + list.length + '</b>개';
    $('empty').hidden = list.length > 0;
    $('empty').textContent = S.products.length ? '찾는 상품이 없어요.' : '아직 준비된 상품이 없어요.';
    $('grid').innerHTML = list.map(function (p) {
      var img = firstImg(p), sold = isSold(p);
      return '<button class="card' + (sold ? ' is-sold' : '') + '" data-id="' + esc(p.id) + '">' +
        '<div class="thumb">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : '') +
        '<div class="badges">' + badgesHtml(p) + '</div>' +
        (sold ? '<div class="sold"><span>품절</span></div>' : '') + '</div>' +
        '<div class="meta">' + (p.brand ? '<div class="brand">' + esc(p.brand) + '</div>' : '') +
        '<div class="name">' + esc(p.name) + '</div>' + priceHtml(p.price, p.list_price) + '</div></button>';
    }).join('');
  }

  /* ---------- 상세 ---------- */
  function find(id) { for (var i = 0; i < S.products.length; i++) if (String(S.products[i].id) === String(id)) return S.products[i]; return null; }

  function openProduct(id, fromHash) {
    var p = find(id);
    if (!p) return;
    S.open = p;
    $('sheetBody').innerHTML = detailHtml(p);
    $('sheet').hidden = false;
    document.body.classList.add('lock');
    $('sheetBody').scrollTop = 0;
    bindGallery();
    if (!fromHash) history.pushState({ p: p.id }, '', '#p=' + encodeURIComponent(p.id));
    if (!PREVIEW && !DEMO) {
      rpc('cat_link_view_product', { p_token: TOKEN, p_sid: SID, p_product_id: p.id }).catch(function (e) { console.warn('[카탈로그] 열람 기록 실패', e); });
    }
  }
  function closeSheet(fromPop) {
    if ($('sheet').hidden) return;
    $('sheet').hidden = true;
    document.body.classList.remove('lock');
    S.open = null;
    if (!fromPop && /^#p=/.test(location.hash)) history.back();
  }

  function detailHtml(p) {
    var imgs = (p.images || []).map(safeUrl).filter(Boolean);
    var h = '';
    if (imgs.length) {
      h += '<div class="gal"><div class="gal-track" id="galTrack">' + imgs.map(function (u, i) {
        return '<img src="' + esc(u) + '" alt="' + esc(p.name) + ' 사진 ' + (i + 1) + '"' + (i ? ' loading="lazy"' : '') + '>';
      }).join('') + '</div>';
      if (imgs.length > 1) {
        h += '<button class="gal-nav prev" data-gal="-1" aria-label="이전 사진"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>' +
          '<button class="gal-nav next" data-gal="1" aria-label="다음 사진"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>' +
          '<span class="gal-count" id="galCount">1 / ' + imgs.length + '</span>';
      }
      h += '</div>';
      if (imgs.length > 1) h += '<div class="gal-dots" id="galDots">' + imgs.map(function (u, i) { return '<i' + (i ? '' : ' class="on"') + '></i>'; }).join('') + '</div>';
    }

    var bh = badgesHtml(p) + (isSold(p) ? '<span class="badge">품절</span>' : '');
    h += '<div class="d-head">' + (bh ? '<div class="badges">' + bh + '</div>' : '') +
      (p.brand ? '<div class="d-brand">' + esc(p.brand) + '</div>' : '') +
      '<h2 class="d-name" id="dName">' + esc(p.name) + '</h2>' +
      (p.summary ? '<p class="d-summary">' + esc(p.summary) + '</p>' : '') +
      priceHtml(p.price, p.list_price) + '</div>';

    h += '<div id="propBox">' + propHtml(p) + '</div>';

    // 포인트
    var pts = (Array.isArray(p.points) ? p.points : []).map(function (x) {
      if (typeof x === 'string') return { title: x, body: '' };
      return { title: x && (x.title || x.k || ''), body: x && (x.body || x.v || '') };
    }).filter(function (x) { return x.title || x.body; });
    if (pts.length) {
      h += '<section class="sec"><h3>상품 포인트</h3><ul class="points">' + pts.map(function (x, i) {
        return '<li><span class="n">' + (i + 1) + '</span><div>' + (x.title ? '<b>' + esc(x.title) + '</b>' : '') + (x.body ? '<p>' + esc(x.body) + '</p>' : '') + '</div></li>';
      }).join('') + '</ul></section>';
    }

    // 옵션별 가격
    var rows = (Array.isArray(p.option_rows) ? p.option_rows : []).filter(function (o) { return o && (o.name || num(o.sale_price) !== null); });
    if (rows.length) {
      var hasFee = rows.some(function (o) { return num(o.commission_rate) !== null; });
      var hasList = rows.some(function (o) { return num(o.consumer_price) !== null; });
      h += '<section class="sec"><h3>옵션별 가격</h3><div class="opt-wrap"><table class="opt-table"><thead><tr><th>옵션</th>' +
        (hasList ? '<th>소비자가</th>' : '') + '<th>판매가</th>' + (hasFee ? '<th>수수료</th>' : '') + '</tr></thead><tbody>' +
        rows.map(function (o, i) {
          return '<tr class="' + (o.soldout ? 'sold' : '') + '"' + (i >= 5 ? ' data-extra hidden' : '') + '><td>' + esc(o.name || '-') +
            (o.soldout ? '<span class="tag-sold">품절</span>' : '') + '</td>' +
            (hasList ? '<td>' + (num(o.consumer_price) !== null ? '<del>' + won(o.consumer_price) + '</del>' : '-') + '</td>' : '') +
            '<td>' + (won(o.sale_price) || '-') + '</td>' +
            (hasFee ? '<td class="fee">' + (pct(o.commission_rate) || '-') + '</td>' : '') + '</tr>';
        }).join('') + '</tbody></table>' +
        (rows.length > 5 ? '<button class="more" data-more>더보기 ▾</button>' : '') + '</div></section>';
    }

    // 배송 · 반품
    h += '<section class="sec"><h3>배송 · 반품</h3><dl class="kv">' +
      '<dt>배송비</dt><dd>' + feeText(p.ship_fee) + '</dd>' +
      '<dt>무료배송 조건</dt><dd>' + overText(p.free_ship_over) + '</dd>' +
      '<dt>단순변심 반품비 (왕복)</dt><dd>' + feeText(p.return_fee) + '</dd>' +
      '<dt>제주 추가비용</dt><dd>' + feeText(p.jeju_fee) + '</dd>' +
      '<dt>도서산간 추가비용</dt><dd>' + feeText(p.island_fee) + '</dd></dl></section>';

    // 상세 설명 · 상세 사진
    var desc = cleanHtml(p.description_html);
    if (desc.replace(/<[^>]*>/g, '').trim() || /<img/i.test(desc)) h += '<section class="sec"><h3>상세 설명</h3><div class="desc">' + desc + '</div></section>';
    var dimgs = (p.detail_images || []).map(safeUrl).filter(Boolean);
    if (dimgs.length) h += '<section class="sec"><h3>상세 사진</h3><div class="d-imgs">' + dimgs.map(function (u) { return '<img src="' + esc(u) + '" alt="" loading="lazy">'; }).join('') + '</div></section>';

    h += '<p class="notice">가격 및 조건은 진행 시점에 따라 변동될 수 있습니다.</p>';
    return h;
  }

  function propHtml(p, err) {
    var q = S.props[p.id];
    if (q && q.status === 'answered') {
      return '<div class="prop done"><p class="prop-t">제안서가 도착했어요</p>' +
        (num(q.commission_rate) !== null ? '<div class="prop-rate"><span>수수료</span><b>' + esc(pct(q.commission_rate)) + '</b></div>' : '') +
        (q.condition_memo ? '<div class="prop-memo">' + esc(q.condition_memo) + '</div>' : '') + '</div>';
    }
    if (q && q.status === 'pending') {
      return '<div class="prop wait"><p class="prop-t">제안서를 요청했어요</p><p class="prop-s">공급사가 확인하면 이 자리에서 볼 수 있어요</p></div>';
    }
    return '<div class="prop"><p class="prop-t">수수료 조건이 궁금하신가요?</p><p class="prop-s">요청하시면 공급사가 맞춤 조건을 보내드려요</p>' +
      (PREVIEW ? '<button class="btn primary" disabled>미리보기에서는 요청되지 않아요</button>'
        : '<button class="btn primary" data-req="' + esc(p.id) + '">제안서 요청하기</button>') +
      (err ? '<p class="prop-err">제안서를 요청하지 못했어요. 잠시 후 다시 시도해 주세요.</p>' : '') + '</div>';
  }

  function requestProposal(id, btn) {
    var p = find(id);
    if (!p || PREVIEW) return;
    btn.disabled = true; btn.textContent = '요청하는 중…';
    var done = function () {
      S.props[p.id] = { product_id: p.id, status: 'pending' };
      $('propBox').innerHTML = propHtml(p);
      renderGrid();
      toast('제안서를 요청했어요');
    };
    if (DEMO) { setTimeout(done, 300); return; }
    rpc('cat_link_request_proposal', { p_token: TOKEN, p_product_id: p.id }).then(function (r) {
      if (r && r.error) throw new Error(r.error);
      done();
    }).catch(function (e) {
      console.warn('[카탈로그] 제안서 요청 실패', e);
      $('propBox').innerHTML = propHtml(p, true);
    });
  }

  function bindGallery() {
    var tr = $('galTrack');
    if (!tr || !$('galCount')) return;
    var n = tr.children.length;
    tr.addEventListener('scroll', function () {
      var i = Math.round(tr.scrollLeft / tr.clientWidth);
      $('galCount').textContent = (i + 1) + ' / ' + n;
      Array.prototype.forEach.call($('galDots').children, function (d, k) { d.classList.toggle('on', k === i); });
    }, { passive: true });
  }

  /* ---------- 이벤트 ---------- */
  $('grid').addEventListener('click', function (e) {
    var c = e.target.closest('.card'); if (c) openProduct(c.getAttribute('data-id'));
  });
  $('chips').addEventListener('click', function (e) {
    var c = e.target.closest('[data-cat]'); if (!c) return;
    S.cat = c.getAttribute('data-cat');
    Array.prototype.forEach.call($('chips').children, function (b) { var on = b === c; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    renderGrid();
  });
  $('q').addEventListener('input', function () { S.q = this.value.trim(); renderGrid(); });
  $('retryBtn').addEventListener('click', load);
  $('sheet').addEventListener('click', function (e) {
    if (e.target.closest('[data-close]')) { closeSheet(); return; }
    var g = e.target.closest('[data-gal]');
    if (g) { var tr = $('galTrack'); tr.scrollBy({ left: tr.clientWidth * Number(g.getAttribute('data-gal')), behavior: 'smooth' }); return; }
    var m = e.target.closest('[data-more]');
    if (m) {
      var wrap = m.parentNode, open = m.getAttribute('data-open') === '1';
      Array.prototype.forEach.call(wrap.querySelectorAll('[data-extra]'), function (r) { r.hidden = open; });
      m.setAttribute('data-open', open ? '0' : '1');
      m.textContent = open ? '더보기 ▾' : '접기 ▴';
      return;
    }
    var r = e.target.closest('[data-req]');
    if (r) requestProposal(r.getAttribute('data-req'), r);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });
  window.addEventListener('popstate', function () {
    var m = /^#p=(.+)$/.exec(location.hash);
    if (m) openProduct(decodeURIComponent(m[1]), true); else closeSheet(true);
  });

  /* ---------- 시연용 예시 데이터 (?t=demo) ---------- */
  function art(bg, fg, label) {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">' +
      '<rect width="800" height="800" fill="' + bg + '"/><circle cx="400" cy="380" r="170" fill="' + fg + '" opacity=".9"/>' +
      '<rect x="300" y="560" width="200" height="22" rx="11" fill="' + fg + '" opacity=".35"/>' +
      '<text x="400" y="400" font-family="sans-serif" font-size="64" font-weight="700" text-anchor="middle" fill="#fff">' + label + '</text></svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  function demoData() {
    return {
      link: { recipient_name: '데모 셀러', manager_name: '브라이트비드 담당자', manager_phone: '010-0000-0000', commission_rate: 20 },
      products: [
        { id: 'd1', name: '퀼팅 패딩 여권케이스 리본 여행파우치', brand: '데모 브랜드 A', category: '파우치·잡화', popular: true,
          summary: '폭신한 퀼팅에 리본 포인트, 여권·카드 수납 여행 파우치', price: 12900, list_price: 15900,
          images: [art('#f3efe9', '#d7a48a', 'A-1'), art('#eef1f6', '#8aa0d7', 'A-2'), art('#f1f6ee', '#8ac79a', 'A-3')],
          points: [{ title: '폭신한 퀼팅 패딩', body: '여권과 카드를 흠집 없이 보관해요.' }, { title: '리본 포인트', body: '가방에 걸어도 예쁜 디자인이에요.' }, { title: '넉넉한 수납', body: '여권·항공권·카드를 한 번에 넣어요.' }],
          option_rows: [
            { name: '실버', consumer_price: 15900, sale_price: 12900, commission_rate: 20 },
            { name: '블랙', consumer_price: 15900, sale_price: 12900, commission_rate: 20 },
            { name: '핑크', consumer_price: 15900, sale_price: 12900, commission_rate: 20 },
            { name: '아이보리', consumer_price: 15900, sale_price: 12900, commission_rate: 18 },
            { name: '네이비', consumer_price: 15900, sale_price: 12900, commission_rate: 18, soldout: true },
            { name: '2개 세트 (색상 선택)', consumer_price: 31800, sale_price: 23900, commission_rate: 22 },
            { name: '3개 세트 (색상 선택)', consumer_price: 47700, sale_price: 33900, commission_rate: 25 }
          ],
          ship_fee: 3000, free_ship_over: 30000, return_fee: 6000, jeju_fee: 3000, island_fee: 5000,
          description_html: '<p><b>여행 준비물 1순위</b> 퀼팅 여권케이스예요.</p><p>폭신한 패딩과 리본 포인트로 가방에 걸어도 예뻐요.</p>',
          detail_images: [art('#faf7f2', '#e0c3a8', '상세')] },
        { id: 'd2', name: '스트라이프 시어서커 파우치', brand: '데모 브랜드 A', category: '파우치·잡화', price: 9900, list_price: 12900,
          summary: '산뜻한 스트라이프 시어서커 소재의 다용도 정리 파우치', images: [art('#eaf2fb', '#6f9ad6', 'B')],
          points: [{ title: '산뜻한 시어서커', body: '구김이 덜하고 가볍게 들고 다니기 좋아요.' }],
          option_rows: [{ name: '블루', consumer_price: 12900, sale_price: 9900 }, { name: '핑크', consumer_price: 12900, sale_price: 9900 }],
          ship_fee: 0, free_ship_over: null, return_fee: 5000, jeju_fee: 3000, island_fee: null },
        { id: 'd3', name: '메모리폼 손목 마우스패드', brand: '데모 브랜드 B', category: '리빙', price: 13900, list_price: 16900, popular: true,
          summary: '손목 부담을 줄여 주는 메모리폼 쿠션 마우스패드', images: [art('#f0f0f0', '#9a9a9a', 'C')],
          option_rows: [{ name: '그레이', consumer_price: 16900, sale_price: 13900 }, { name: '베이지', consumer_price: 16900, sale_price: 13900 }],
          ship_fee: 3000, free_ship_over: 20000, return_fee: 6000, jeju_fee: 3000, island_fee: 5000 },
        { id: 'd4', name: '세라믹 머그 2종 세트', brand: '데모 브랜드 B', category: '리빙', price: 18900, list_price: 24000,
          summary: '도톰한 세라믹으로 오래 따뜻하게', images: [art('#f6efe6', '#c99b6d', 'D')],
          option_rows: [{ name: '크림', consumer_price: 24000, sale_price: 18900, soldout: true }, { name: '차콜', consumer_price: 24000, sale_price: 18900, soldout: true }],
          ship_fee: 3500, free_ship_over: 30000, return_fee: 7000, jeju_fee: 3000, island_fee: 6000 },
        { id: 'd5', name: '데일리 실버 볼 귀걸이', brand: '데모 브랜드 C', category: '주얼리', price: 19000, list_price: 26000,
          summary: '매일 하기 좋은 작은 볼 귀걸이', images: [art('#eef0f3', '#aab3c0', 'E'), art('#f3f0ee', '#c0b0aa', 'E-2')],
          option_rows: [{ name: '4mm', consumer_price: 26000, sale_price: 19000 }, { name: '6mm', consumer_price: 28000, sale_price: 21000 }],
          ship_fee: 3000, free_ship_over: 50000, return_fee: 6000, jeju_fee: 3000, island_fee: 5000 },
        { id: 'd6', name: '체인 레이어드 목걸이', brand: '데모 브랜드 C', category: '주얼리', price: 29000, list_price: 39000,
          summary: '하나로 레이어드한 느낌', images: [art('#f4f1ea', '#c8b27a', 'F')],
          option_rows: [{ name: '골드', consumer_price: 39000, sale_price: 29000 }, { name: '실버', consumer_price: 39000, sale_price: 29000 }],
          ship_fee: 3000, free_ship_over: 50000, return_fee: 6000, jeju_fee: 3000, island_fee: 5000 }
      ],
      proposals: [
        { product_id: 'd3', status: 'pending' },
        { product_id: 'd5', status: 'answered', commission_rate: 25, condition_memo: '첫 공구는 7일 진행 기준이에요.\n100개 이상 판매 시 다음 공구부터 수수료 27%로 올려 드려요.' }
      ]
    };
  }

  /* ---------- 시작 ---------- */
  if (PREVIEW) { $('previewBar').hidden = false; document.body.classList.add('preview'); }
  if (!TOKEN) { fail('invalid'); return; }
  load();
})();
