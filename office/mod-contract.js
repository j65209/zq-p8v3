/* 브라이트비드 오피스 — 전자계약 모듈 (보낸 계약 · 계약 보내기 · 템플릿 · 받은 계약)
   데이터: supabase/office-contract.sql (oc_templates · oc_contracts · oc_events · oc_settings, 비공개 버킷 contracts)
   서명 페이지: /sign/?t=<토큰> (sign/), 공통 도구: sign/contract-core.js
   표가 아직 없으면 "데이터 표 준비 중" 띠 + 예시 데이터(이 브라우저 안에서만 바뀜). */
(function () {
  'use strict';
  var O = window.OFFICE; if (!O) return;
  var esc = O.esc, icon = O.icon, toast = O.toast;
  var SITE = 'https://brightbeed.kr';
  var BUCKET = 'contracts';
  var LIST_COLS = 'id,token,kind,template_id,title,status,recipient_name,recipient_phone,recipient_email,seller_ref,doc_kind,pdf_path,due_at,sent_at,viewed_at,signed_at,canceled_at,signer_name,signed_pdf_path,memo,created_at';
  var STATE = { draft: ['작성 중', ''], sent: ['서명 대기', 'warn'], signed: ['서명 완료', 'ok'], expired: ['기한 지남', 'bad'], canceled: ['취소', 'bad'] };
  var PH_SUGGEST = ['셀러명', '셀러 연락처', '상품명', '공구 시작일', '공구 종료일', '수수료율', '정산일', '계약일'];

  // ---------- 공통 ----------
  var corePromise = null;
  function core() {
    if (window.ContractCore) return Promise.resolve(window.ContractCore);
    if (!corePromise) corePromise = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = '../sign/contract-core.js?v=202612101';
      s.onload = function () { res(window.ContractCore); }; s.onerror = function () { corePromise = null; rej(new Error('계약 도구를 못 불러왔어요')); };
      document.head.appendChild(s);
    });
    return corePromise;
  }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function hex(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (x) { return (x < 16 ? '0' : '') + x.toString(16); }).join(''); }
  function uuid() { if (crypto.randomUUID) return crypto.randomUUID(); var h = hex(16); return h.slice(0, 8) + '-' + h.slice(8, 12) + '-4' + h.slice(13, 16) + '-a' + h.slice(17, 20) + '-' + h.slice(20, 32); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { d = d ? new Date(d) : new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function korDate(d) { d = d ? new Date(d) : new Date(); return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일'; }
  function dt(iso) { if (!iso) return '–'; var d = new Date(iso); return d.getFullYear() % 100 + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function dOnly(iso) { if (!iso) return '–'; var d = new Date(iso); return d.getFullYear() % 100 + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()); }
  function dueIso(day) { return day ? new Date(day + 'T23:59:59+09:00').toISOString() : null; }
  function stateOf(c) { return c.status === 'sent' && c.due_at && new Date(c.due_at) < new Date() ? 'expired' : c.status; }
  function badge(st) { var s = STATE[st] || [st, '']; return '<span class="badge ' + s[1] + '">' + esc(s[0]) + '</span>'; }
  function signUrl(c) { return SITE + '/sign/?t=' + encodeURIComponent(c.token); }
  async function copyText(s) {
    try { await navigator.clipboard.writeText(s); return true; } catch (e) {
      var t = document.createElement('textarea'); t.value = s; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e2) { ok = false; } t.remove(); return ok;
    }
  }
  function device(ua) {
    ua = ua || ''; if (!ua) return '';
    var os = /iPhone|iPad/.test(ua) ? 'iPhone' : /Android/.test(ua) ? '안드로이드' : /Windows/.test(ua) ? '윈도우 PC' : /Mac OS/.test(ua) ? '맥' : '기타';
    var br = /KAKAOTALK/i.test(ua) ? '카카오톡' : /Instagram/i.test(ua) ? '인스타그램' : /NAVER/i.test(ua) ? '네이버' : /SamsungBrowser/.test(ua) ? '삼성 인터넷' : /Edg\//.test(ua) ? '엣지' : /Chrome\//.test(ua) ? '크롬' : /Safari\//.test(ua) ? '사파리' : '';
    return os + (br ? ' · ' + br : '');
  }
  function fail(e, what) { console.warn('[contract]', e); toast((what || '저장하지 못했어요') + (O.isMissingTable(e) ? ' — 데이터 표가 아직 없어요 (SQL 실행 필요)' : ''), true); }

  // ---------- 데이터 (DB 또는 예시) ----------
  var D = { mode: null, tpls: [], list: [], stamp: null, sellers: null, mem: {}, rows: {}, events: {} };
  var BANNER = '전자계약 데이터 표 준비 중 — 사장님이 supabase/office-contract.sql 을 실행하면 켜져요 (지금은 예시 데이터, 새로고침하면 사라짐)';

  async function init(force) {
    if (D.mode && !force) return;
    var CC = await core();
    var sb = O.sb;
    var r = await Promise.all([
      sb.from('oc_templates').select('*').is('deleted_at', null).order('is_default', { ascending: false }).order('created_at'),
      sb.from('oc_contracts').select(LIST_COLS).order('created_at', { ascending: false }).limit(2000),
      sb.from('oc_settings').select('*').eq('key', 'stamp').maybeSingle()
    ]);
    if (r.some(function (x) { return x.error; })) {
      var e = r.find(function (x) { return x.error; }).error;
      console.warn('[contract] 표 읽기', e);
      if (D.mode !== 'demo') demoSeed(CC);
      D.mode = 'demo'; O.banner(BANNER, 'contract');
      return;
    }
    D.mode = 'db'; O.banner('', 'contract');
    D.tpls = r[0].data || []; D.list = r[1].data || []; D.stamp = r[2].data && r[2].data.value ? r[2].data.value.image : null;
    if (!D.tpls.some(function (t) { return t.is_default; })) {      // 기본 공구 계약 양식이 없으면 넣어 둠
      var ins = await sb.from('oc_templates').insert({ title: CC.DEFAULT_TEMPLATE.title, kind: 'text', body: CC.DEFAULT_TEMPLATE.body, fields: [], is_default: true }).select().single();
      if (!ins.error) D.tpls.unshift(ins.data);
    }
  }

  function demoSeed(CC) {
    var now = Date.now(), day = 864e5;
    var tpl = Object.assign({ id: 'demo-tpl', created_at: new Date(now - 30 * day).toISOString(), updated_at: new Date(now - 30 * day).toISOString() }, CC.DEFAULT_TEMPLATE);
    D.tpls = [tpl];
    D.stamp = CC.demoStamp();
    var people = [
      ['김하늘', '@haneul.daily', 'signed', -9, -2], ['박서윤', '@seoyun_pick', 'sent', -2, 5], ['이도현', '@dohyun.home', 'sent', -12, -3],
      ['최유나', '@yuna.mom', 'draft', -1, 7], ['정민서', '@minseo.closet', 'canceled', -6, 1], ['한지우', '@jiwoo.table', 'signed', -20, -14]
    ];
    D.list = people.map(function (p, i) {
      var sent = p[2] === 'draft' ? null : new Date(now + p[3] * day).toISOString();
      var signed = p[2] === 'signed' ? new Date(now + (p[3] + 2) * day).toISOString() : null;
      var values = { '셀러명': p[0] + ' (' + p[1] + ')', '셀러 연락처': '010-0000-000' + i, '상품명': ['코페리 데일리 미니 크로스백', '야르 실버 볼 귀걸이', '아페티 진주 목걸이'][i % 3], '공구 시작일': korDate(now + 3 * day), '공구 종료일': korDate(now + 9 * day), '수수료율': String(15 + (i % 3) * 5), '정산일': korDate(now + 40 * day), '계약일': korDate(sent || now) };
      var row = {
        id: 'demo-' + i, token: hex(32), kind: 'sent', template_id: 'demo-tpl', title: '공동구매 위탁 판매 계약서 — ' + p[0], status: p[2],
        recipient_name: p[0], recipient_phone: '010-0000-000' + i, recipient_email: '', seller_ref: null, doc_kind: 'text',
        body: CC.fill(tpl.body, values), fill_values: values, fields: [], our_sign: D.stamp,
        due_at: dueIso(ymd(now + p[4] * day)), sent_at: sent, viewed_at: sent && p[2] !== 'canceled' ? new Date(new Date(sent).getTime() + 3600e3).toISOString() : null,
        signed_at: signed, canceled_at: p[2] === 'canceled' ? new Date(now - 4 * day).toISOString() : null,
        signer_name: signed ? p[0] : null, signer_ip: signed ? '211.234.*.*' : null, signer_ua: signed ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) KAKAOTALK' : null,
        sign_image: signed ? demoSignature(p[0]) : null, signer_values: {}, memo: '', created_at: new Date(now + (p[3] - 0.2) * day).toISOString()
      };
      D.rows[row.id] = row;
      D.events[row.id] = demoEvents(row);
      return row;
    });
    D.list.push({ id: 'demo-in-1', token: hex(32), kind: 'received', title: '[받은 계약] 촬영 스튜디오 대관 계약서', status: 'signed', recipient_name: '○○스튜디오', doc_kind: 'pdf', signed_at: new Date(now - 15 * day).toISOString(), signed_pdf_path: null, memo: '종이 계약 스캔본', created_at: new Date(now - 15 * day).toISOString() });
  }
  function demoSignature(name) {
    var cv = document.createElement('canvas'); cv.width = 360; cv.height = 120;
    var g = cv.getContext('2d'); g.strokeStyle = '#111827'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(20, 80);
    for (var x = 20; x < 330; x += 6) g.lineTo(x, 70 - Math.sin(x / 22 + name.length) * 26 - Math.cos(x / 9) * 6);
    g.stroke(); return cv.toDataURL('image/png');
  }
  function demoEvents(c) {
    var ev = [{ kind: 'created', created_at: c.created_at }];
    if (c.sent_at) ev.push({ kind: 'sent', created_at: c.sent_at });
    if (c.viewed_at) ev.push({ kind: 'viewed', created_at: c.viewed_at, ip: '211.234.*.*', ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) KAKAOTALK' });
    if (c.signed_at) ev.push({ kind: 'signed', created_at: c.signed_at, ip: c.signer_ip, ua: c.signer_ua, memo: c.signer_name });
    if (c.canceled_at) ev.push({ kind: 'canceled', created_at: c.canceled_at });
    return ev;
  }

  async function getRow(id) {
    if (D.mode === 'demo') return D.rows[id] || D.list.find(function (x) { return x.id === id; }) || null;
    var r = await O.sb.from('oc_contracts').select('*').eq('id', id).maybeSingle();
    if (r.error) throw r.error;
    return r.data;
  }
  async function getEvents(id) {
    if (D.mode === 'demo') return D.events[id] || [];
    var r = await O.sb.from('oc_events').select('*').eq('contract_id', id).order('created_at');
    return r.data || [];
  }
  async function addEvent(id, kind, memo) {
    if (D.mode === 'demo') { (D.events[id] = D.events[id] || []).push({ kind: kind, memo: memo || null, created_at: new Date().toISOString() }); return; }
    var r = await O.sb.from('oc_events').insert({ contract_id: id, kind: kind, memo: memo || null });
    if (r.error) console.warn('[contract] 기록', r.error);
  }
  async function saveRow(row, isNew) {
    if (D.mode === 'demo') {
      var cur = D.rows[row.id] || {};
      var full = Object.assign(cur, row); D.rows[row.id] = full;
      var i = D.list.findIndex(function (x) { return x.id === row.id; });
      if (i >= 0) D.list[i] = full; else D.list.unshift(full);
      return full;
    }
    var q = isNew ? O.sb.from('oc_contracts').insert(row) : O.sb.from('oc_contracts').update(row).eq('id', row.id);
    var r = await q.select(LIST_COLS).single();
    if (r.error) throw r.error;
    var j = D.list.findIndex(function (x) { return x.id === row.id; });
    if (j >= 0) D.list[j] = r.data; else D.list.unshift(r.data);
    return r.data;
  }
  async function saveTpl(t) {
    if (D.mode === 'demo') {
      if (!t.id) t.id = 'demo-tpl-' + hex(4);
      t.updated_at = new Date().toISOString(); t.created_at = t.created_at || t.updated_at;
      var i = D.tpls.findIndex(function (x) { return x.id === t.id; });
      if (i >= 0) D.tpls[i] = Object.assign(D.tpls[i], t); else D.tpls.push(t);
      return D.tpls.find(function (x) { return x.id === t.id; });
    }
    var row = { title: t.title, kind: t.kind, body: t.body || null, pdf_path: t.pdf_path || null, page_count: t.page_count || null, fields: t.fields || [], is_default: !!t.is_default };
    var r = t.id ? await O.sb.from('oc_templates').update(row).eq('id', t.id).select().single() : await O.sb.from('oc_templates').insert(row).select().single();
    if (r.error) throw r.error;
    var k = D.tpls.findIndex(function (x) { return x.id === r.data.id; });
    if (k >= 0) D.tpls[k] = r.data; else D.tpls.push(r.data);
    return r.data;
  }
  async function delTpl(t) {
    if (D.mode !== 'demo') { var r = await O.sb.from('oc_templates').update({ deleted_at: new Date().toISOString() }).eq('id', t.id); if (r.error) throw r.error; }
    D.tpls = D.tpls.filter(function (x) { return x.id !== t.id; });
  }
  async function putFile(path, blob, type) {
    if (D.mode === 'demo') { D.mem[path] = await blob.arrayBuffer(); return path; }
    var r = await O.sb.storage.from(BUCKET).upload(path, blob, { contentType: type || 'application/pdf', upsert: true, cacheControl: '3600' });
    if (r.error) throw r.error;
    return path;
  }
  async function getFile(path) {
    if (D.mode === 'demo') { if (!D.mem[path]) throw new Error('예시 데이터라 파일이 없어요'); return D.mem[path].slice(0); }
    var r = await O.sb.storage.from(BUCKET).download(path);
    if (r.error) throw r.error;
    return await r.data.arrayBuffer();
  }
  async function copyFile(from, to) {
    if (D.mode === 'demo') { D.mem[to] = D.mem[from]; return; }
    var r = await O.sb.storage.from(BUCKET).copy(from, to);
    if (r.error) throw r.error;
  }
  async function viewUrl(path, seconds) {
    if (D.mode === 'demo') return URL.createObjectURL(new Blob([D.mem[path]], { type: 'application/pdf' }));
    var r = await O.sb.storage.from(BUCKET).createSignedUrl(path, Math.max(3600, Math.round(seconds)));
    if (r.error) throw r.error;
    return r.data.signedUrl;
  }
  async function saveStamp(img) {
    D.stamp = img;
    if (D.mode === 'demo') return;
    var r = await O.sb.from('oc_settings').upsert({ key: 'stamp', value: { image: img }, updated_at: new Date().toISOString() });
    if (r.error) throw r.error;
  }
  async function sellers() {
    if (D.sellers) return D.sellers;
    var r = await O.sb.from('cat_sellers_master').select('id,name,contact_name,ig,phone,email,tier,status').order('tier').limit(3000);
    if (r.error) {
      D.sellers = D.mode === 'demo' ? [
        { id: 's1', name: '김하늘', ig: 'haneul.daily', phone: '010-0000-0001', email: '', tier: 'seller', status: '거래중' },
        { id: 's2', name: '박서윤', ig: 'seoyun_pick', phone: '010-0000-0002', email: 'seoyun@example.com', tier: 'seller', status: '거래중' },
        { id: 's3', name: '오다은', ig: 'daeun.life', phone: '', email: '', tier: 'influencer', status: '대기' }
      ] : [];
      D.sellersMissing = true;
    } else D.sellers = r.data || [];
    return D.sellers;
  }
  function sellerName(s) { return s.name || s.contact_name || (s.ig ? '@' + s.ig : '이름 없음'); }

  function loading(el, msg) { el.innerHTML = '<div class="card empty"><b>' + esc(msg || '불러오는 중…') + '</b></div>'; }
  async function guard(el, fn) {
    loading(el);
    try { await init(); await fn(); }
    catch (e) { console.error(e); el.innerHTML = '<div class="card empty"><b>화면을 그리지 못했어요</b>' + esc(e.message || '') + '</div>'; }
  }

  /* =====================================================================
     1) 보낸 계약 목록
     ===================================================================== */
  var LS = { st: '', q: '' };
  function renderList(el, p) {
    if (p.path[1] === 'new') return guard(el, function () { return renderSend(el, p.query); });
    if (p.path[1]) return guard(el, function () { return renderDetail(el, p.path[1]); });
    guard(el, function () {
      var all = D.list.filter(function (c) { return c.kind !== 'received'; });
      var cnt = { '': all.length };
      all.forEach(function (c) { var s = stateOf(c); cnt[s] = (cnt[s] || 0) + 1; });
      var monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
      var signedMonth = all.filter(function (c) { return c.status === 'signed' && new Date(c.signed_at) >= monthStart; }).length;
      el.innerHTML =
        '<div class="head"><div><h1>전자계약</h1><p>보낸 계약의 서명 진행 상황이에요. 서명 링크는 직원이 카톡 · 문자로 직접 전달해요.</p></div>' +
        '<div class="acts"><a class="btn" href="#/contract-tpl">' + icon('file') + '템플릿</a><a class="btn pri" href="#/contract/new">' + icon('send') + '계약 보내기</a></div></div>' +
        '<div class="kpis">' +
        kpi('서명 대기', cnt.sent || 0, '건', '받는 분이 서명하기 전') +
        kpi('이번 달 서명 완료', signedMonth, '건', '전체 ' + (cnt.signed || 0) + '건') +
        kpi('기한 지남', cnt.expired || 0, '건', '새로 보내야 해요') +
        kpi('작성 중', cnt.draft || 0, '건', '아직 안 보냄') + '</div>' +
        '<div class="toolbar"><div class="chips" id="ocChips"></div></div>' +
        '<div class="card" id="ocTable"></div>';
      $('#ocChips').innerHTML = [['', '전체'], ['draft', '작성 중'], ['sent', '서명 대기'], ['signed', '서명 완료'], ['expired', '기한 지남'], ['canceled', '취소']].map(function (c) {
        return '<button class="chip' + (LS.st === c[0] ? ' on' : '') + '" type="button" data-st="' + c[0] + '">' + c[1] + '<em>' + (cnt[c[0]] || 0) + '</em></button>';
      }).join('');
      $$('#ocChips .chip').forEach(function (b) { b.onclick = function () { LS.st = b.dataset.st; $$('#ocChips .chip').forEach(function (x) { x.classList.toggle('on', x === b); }); draw(); }; });
      LS.q = '';
      O.onSearch(function (q) { LS.q = q; draw(); }, '계약 제목 · 수신자 검색');
      function draw() {
        var rows = all.filter(function (c) {
          if (LS.st && stateOf(c) !== LS.st) return false;
          if (LS.q && ((c.title || '') + ' ' + (c.recipient_name || '') + ' ' + (c.recipient_phone || '') + ' ' + (c.recipient_email || '')).toLowerCase().indexOf(LS.q) < 0) return false;
          return true;
        });
        if (!rows.length) { $('#ocTable').innerHTML = '<div class="empty"><b>' + (all.length ? '맞는 계약이 없어요' : '아직 보낸 계약이 없어요') + '</b>' + (all.length ? '검색어 · 상태를 바꿔 보세요' : '위 [계약 보내기] 로 첫 계약을 보내 보세요') + '</div>'; return; }
        $('#ocTable').innerHTML = '<div class="tbl-wrap"><table class="tbl stackable m-contract-tbl"><thead><tr><th>상태</th><th>계약 제목</th><th>수신자</th><th>발송일</th><th>서명 기한</th><th>완료일</th><th class="r"></th></tr></thead><tbody>' +
          rows.map(function (c) {
            var st = stateOf(c);
            return '<tr data-id="' + esc(c.id) + '"><td data-l="상태" class="nowrap">' + badge(st) + (st === 'sent' && c.viewed_at ? ' <span class="muted small">열람함</span>' : '') + '</td>' +
              '<td data-l="계약 제목"><b class="m-contract-ttl">' + esc(c.title) + '</b></td>' +
              '<td data-l="수신자">' + esc(c.recipient_name || '–') + (c.recipient_phone ? '<div class="muted small">' + esc(c.recipient_phone) + '</div>' : '') + '</td>' +
              '<td data-l="발송일" class="nowrap">' + dOnly(c.sent_at) + '</td>' +
              '<td data-l="서명 기한" class="nowrap' + (st === 'expired' ? ' m-contract-bad' : '') + '">' + dOnly(c.due_at) + '</td>' +
              '<td data-l="완료일" class="nowrap">' + dOnly(c.signed_at) + '</td>' +
              '<td class="r nowrap" data-l="">' + (st === 'sent' ? '<button class="btn sm" type="button" data-copy="' + esc(c.id) + '">' + icon('copy') + '링크 복사</button>' : '') + '</td></tr>';
          }).join('') + '</tbody></table></div>';
        $$('#ocTable tr[data-id]').forEach(function (tr) { tr.onclick = function (e) { if (e.target.closest('[data-copy]')) return; O.go('contract/' + tr.dataset.id); }; });
        $$('#ocTable [data-copy]').forEach(function (b) {
          b.onclick = async function () { var c = all.find(function (x) { return x.id === b.dataset.copy; }); toast((await copyText(signUrl(c))) ? '서명 링크를 복사했어요' : '복사하지 못했어요', false); };
        });
      }
      draw();
    });
  }
  function kpi(l, v, unit, s) { return '<div class="card kpi"><div class="l">' + esc(l) + '</div><div class="v">' + v + '<small>' + unit + '</small></div><div class="s">' + esc(s) + '</div></div>'; }

  /* =====================================================================
     2) 계약 보내기
     ===================================================================== */
  async function renderSend(el, query) {
    var CC = await core();
    if (!D.tpls.length) { el.innerHTML = '<div class="card empty"><b>템플릿이 없어요</b><a href="#/contract-tpl">템플릿</a>에서 먼저 만들어 주세요</div>'; return; }
    var draft = query.draft ? await getRow(query.draft) : null;
    var S = {
      tpl: D.tpls.find(function (t) { return t.id === ((draft && draft.template_id) || query.tpl); }) || D.tpls[0],
      name: draft ? draft.recipient_name || '' : '', phone: draft ? draft.recipient_phone || '' : '', email: draft ? draft.recipient_email || '' : '',
      seller: draft ? draft.seller_ref : null, values: draft ? Object.assign({}, draft.fill_values || {}) : {}, touched: {},
      title: draft ? draft.title : '', titleTouched: !!draft, due: draft && draft.due_at ? ymd(draft.due_at) : ymd(Date.now() + 7 * 864e5),
      stamp: draft ? !!draft.our_sign || !draft.id : true, memo: draft ? draft.memo || '' : ''
    };
    if (draft) Object.keys(S.values).forEach(function (k) { S.touched[k] = 1; });

    el.innerHTML =
      '<a class="back m-contract-back" href="#/contract">' + icon('chev') + '보낸 계약</a>' +
      '<div class="head"><div><h1>' + (draft ? '작성 중인 계약 이어서' : '계약 보내기') + '</h1><p>템플릿을 고르고 받는 분 · 내용을 채우면 서명 링크가 만들어져요. 자동으로 보내지 않아요.</p></div></div>' +
      '<div class="m-contract-send">' +
      '<div class="m-contract-form">' +
      '<section class="card m-contract-sec"><h3><b>1</b>템플릿</h3><div class="field"><select class="input" id="sTpl">' +
      D.tpls.map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.title) + (t.kind === 'pdf' ? ' (PDF)' : '') + '</option>'; }).join('') + '</select></div>' +
      '<a class="small" href="#/contract-tpl">템플릿 고치기 · PDF 올리기 →</a></section>' +
      '<section class="card m-contract-sec"><h3><b>2</b>받는 분</h3>' +
      '<div class="field m-contract-picker"><label>셀러 명단에서 고르기</label><input class="input" id="sPick" placeholder="이름 · 인스타 아이디 · 연락처 검색" autocomplete="off"><div class="m-contract-drop" id="sDrop" hidden></div><div class="hint muted small" id="sPickHint"></div></div>' +
      '<div class="field"><label>이름<span class="req">*</span></label><input class="input" id="sName" maxlength="100" value="' + esc(S.name) + '"></div>' +
      '<div class="row2"><div class="field"><label>연락처</label><input class="input" id="sPhone" maxlength="50" inputmode="tel" value="' + esc(S.phone) + '"></div>' +
      '<div class="field"><label>이메일</label><input class="input" id="sEmail" maxlength="200" inputmode="email" value="' + esc(S.email) + '"></div></div></section>' +
      '<section class="card m-contract-sec"><h3><b>3</b>계약 내용</h3>' +
      '<div class="field"><label>계약 제목<span class="req">*</span></label><input class="input" id="sTitle" maxlength="200"></div>' +
      '<div id="sVals"></div></section>' +
      '<section class="card m-contract-sec"><h3><b>4</b>서명 기한 · 우리 쪽 서명</h3>' +
      '<div class="field"><label>서명 기한<span class="req">*</span></label><input class="input" type="date" id="sDue" min="' + ymd() + '" value="' + esc(S.due) + '"><div class="hint muted small">이날 밤 11시 59분까지 서명할 수 있어요</div></div>' +
      '<div class="m-contract-stamp"><div class="sw-line"><button class="switch" type="button" id="sStampSw" aria-checked="' + S.stamp + '" aria-label="도장 넣기"></button>브라이트비드 도장 미리 넣기</div>' +
      '<div class="m-contract-stampbox" id="sStampBox"></div>' +
      '<label class="btn sm">' + icon('image') + '도장 이미지 바꾸기<input type="file" id="sStampFile" accept="image/png,image/jpeg,image/webp" hidden></label></div>' +
      '<div class="field" style="margin-top:14px"><label>메모 (우리만 봐요)</label><textarea class="input" id="sMemo" maxlength="1000">' + esc(S.memo) + '</textarea></div></section>' +
      '<div class="m-contract-actions"><button class="btn" type="button" id="sDraft">임시 저장</button><button class="btn pri" type="button" id="sSend">' + icon('link') + '서명 링크 만들기</button></div>' +
      '</div>' +
      '<aside class="m-contract-preview"><div class="m-contract-prevh">미리보기 <span class="muted small">받는 분이 보는 화면</span></div><div class="m-contract-prevbody" id="sPrev"></div></aside>' +
      '</div>';

    var tplSel = $('#sTpl'); tplSel.value = S.tpl.id;
    tplSel.onchange = function () { S.tpl = D.tpls.find(function (t) { return t.id === tplSel.value; }); if (!S.titleTouched) S.title = ''; drawVals(); drawPreview(true); };
    function autoValues() {
      var a = { '셀러명': S.sellerLabel || S.name, '셀러 연락처': S.phone, '연락처': S.phone, '이메일': S.email, '셀러 이메일': S.email, '계약일': korDate() };
      Object.keys(a).forEach(function (k) { if (!S.touched[k]) S.values[k] = a[k]; });
      if (!S.titleTouched) { S.title = S.tpl.title + (S.name ? ' — ' + S.name : ''); $('#sTitle').value = S.title; }
    }
    function usFields() { return (S.tpl.fields || []).filter(function (f) { return f.who === 'us' && f.type !== 'sign'; }); }
    function drawVals() {
      autoValues();
      var box = $('#sVals');
      if (S.tpl.kind === 'pdf') {
        var us = usFields();
        box.innerHTML = us.length ? '<p class="muted small m-contract-p">PDF 위 우리 쪽 칸</p>' + us.map(function (f) {
          var v = S.values[f.id] != null ? S.values[f.id] : (f.type === 'name' ? CC.COMPANY : f.type === 'date' ? korDate() : '');
          S.values[f.id] = v;
          return '<div class="field"><label>' + esc(f.label || CC.TYPE_LABEL[f.type]) + '</label><input class="input" data-k="' + esc(f.id) + '" value="' + esc(v) + '"></div>';
        }).join('') : '<p class="muted small m-contract-p">이 PDF 에는 우리가 채울 칸이 없어요. 받는 분 칸은 서명할 때 채워져요.</p>';
      } else {
        var ks = CC.placeholders(S.tpl.body);
        box.innerHTML = ks.length ? '<p class="muted small m-contract-p">본문의 {{자리}} 를 채워요. 받는 분 정보 · 오늘 날짜는 저절로 들어가요.</p>' + ks.map(function (k) {
          return '<div class="field"><label>' + esc(k) + '</label><input class="input" data-k="' + esc(k) + '" value="' + esc(S.values[k] || '') + '" placeholder="' + esc(hintFor(k)) + '"></div>';
        }).join('') : '<p class="muted small m-contract-p">이 양식에는 채울 자리가 없어요.</p>';
      }
      $$('input[data-k]', box).forEach(function (inp) {
        inp.oninput = function () { S.values[inp.dataset.k] = inp.value; S.touched[inp.dataset.k] = 1; drawPreview(); };
      });
    }
    function hintFor(k) {
      return { '수수료율': '예: 20 (숫자만)', '공구 시작일': '예: 2026년 12월 15일', '공구 종료일': '예: 2026년 12월 21일', '정산일': '예: 판매 종료 다음 달 10일', '상품명': '예: 코페리 데일리 미니 크로스백' }[k] || '';
    }
    $('#sTitle').oninput = function () { S.title = this.value; S.titleTouched = true; drawPreview(); };
    ['Name', 'Phone', 'Email'].forEach(function (k) {
      $('#s' + k).oninput = function () { S[k.toLowerCase()] = this.value.trim(); if (k === 'Name') S.sellerLabel = ''; autoValues(); $$('#sVals input[data-k]').forEach(function (inp) { if (!S.touched[inp.dataset.k] && S.values[inp.dataset.k] != null) inp.value = S.values[inp.dataset.k]; }); drawPreview(); };
    });
    $('#sDue').onchange = function () { S.due = this.value; };
    $('#sMemo').oninput = function () { S.memo = this.value; };
    $('#sStampSw').onclick = function () { S.stamp = !S.stamp; this.setAttribute('aria-checked', S.stamp); drawStamp(); drawPreview(); };
    function drawStamp() {
      $('#sStampBox').innerHTML = D.stamp ? '<img src="' + esc(D.stamp) + '" alt="도장"' + (S.stamp ? '' : ' class="off"') + '>' : '<span class="muted small">도장 이미지가 아직 없어요 — 오른쪽 버튼으로 올려 주세요</span>';
    }
    $('#sStampFile').onchange = async function () {
      var f = this.files[0]; this.value = ''; if (!f) return;
      if (f.size > 5 * 1048576) { toast('5MB 이하 이미지로 올려 주세요', true); return; }
      try {
        var img = await CC.toPng(await CC.fileToDataUrl(f), 600, true);   // 흰 바탕은 투명하게
        await saveStamp(img); S.stamp = true; $('#sStampSw').setAttribute('aria-checked', 'true'); drawStamp(); drawPreview(); toast('도장 이미지를 저장했어요');
      } catch (e) { fail(e, '도장을 저장하지 못했어요'); }
    };

    // 셀러 명단에서 고르기
    var list = await sellers();
    $('#sPickHint').textContent = D.sellersMissing ? (D.mode === 'demo' ? '예시 셀러예요 — 셀러 명단 표가 생기면 실제 명단이 나와요' : '셀러 명단 표가 아직 없어요 — 아래에 직접 입력해 주세요') : '셀러 ' + list.length + '명';
    var pick = $('#sPick'), drop = $('#sDrop');
    pick.oninput = function () {
      var q = pick.value.trim().toLowerCase();
      if (!q) { drop.hidden = true; return; }
      var hits = list.filter(function (s) { return ((s.name || '') + ' ' + (s.contact_name || '') + ' ' + (s.ig || '') + ' ' + (s.phone || '') + ' ' + (s.email || '')).toLowerCase().indexOf(q) >= 0; }).slice(0, 12);
      drop.innerHTML = hits.length ? hits.map(function (s) {
        return '<button type="button" data-sid="' + esc(s.id) + '"><b>' + esc(sellerName(s)) + '</b>' + (s.ig ? ' <span class="muted">@' + esc(s.ig) + '</span>' : '') +
          '<span class="muted small">' + esc([s.phone, s.email, s.tier === 'seller' ? '셀러' : '인플루언서', s.status].filter(Boolean).join(' · ')) + '</span></button>';
      }).join('') : '<div class="muted small" style="padding:10px 12px">찾는 사람이 없어요 — 아래에 직접 입력해 주세요</div>';
      drop.hidden = false;
      $$('button[data-sid]', drop).forEach(function (b) {
        b.onclick = function () {
          var s = list.find(function (x) { return String(x.id) === b.dataset.sid; });
          S.seller = String(s.id); S.name = s.contact_name || s.name || (s.ig ? '@' + s.ig : ''); S.phone = s.phone || ''; S.email = s.email || '';
          $('#sName').value = S.name; $('#sPhone').value = S.phone; $('#sEmail').value = S.email;
          S.sellerLabel = (s.name || S.name) + (s.ig ? ' (@' + s.ig + ')' : '');
          pick.value = ''; drop.hidden = true; drawVals(); drawPreview(); toast(sellerName(s) + ' 님을 골랐어요');
        };
      });
    };
    pick.onblur = function () { setTimeout(function () { drop.hidden = true; }, 200); };

    // 미리보기
    var pdfDrawn = null;
    async function drawPreview(force) {
      var box = $('#sPrev');
      var c = previewContract();
      if (S.tpl.kind !== 'pdf') { pdfDrawn = null; box.innerHTML = CC.textDocHtml(c, { signHere: true }); return; }
      if (pdfDrawn !== S.tpl.id || force) {
        pdfDrawn = S.tpl.id; box.innerHTML = '<div class="empty small">PDF 를 그리고 있어요…</div>';
        try {
          await CC.renderPdf(await getFile(S.tpl.pdf_path), box, { width: Math.max(280, box.clientWidth - 24), onPage: function () {} });
        } catch (e) { box.innerHTML = '<div class="empty"><b>PDF 를 열지 못했어요</b>' + esc(e.message || '') + '</div>'; return; }
      }
      $$('.cc-layer', box).forEach(function (layer) {
        var pg = +layer.parentNode.dataset.page; layer.innerHTML = '';
        (S.tpl.fields || []).filter(function (f) { return (f.page || 1) === pg; }).forEach(function (f) { layer.appendChild(fieldEl(CC, f, c)); });
      });
    }
    function previewContract() {
      return {
        title: S.title || S.tpl.title, doc_kind: S.tpl.kind, recipient_name: S.name,
        body: S.tpl.kind === 'pdf' ? '' : CC.fill(S.tpl.body, S.values, true),
        fields: S.tpl.fields || [], values: S.values, our_sign: S.stamp ? D.stamp : null, sent_at: new Date().toISOString()
      };
    }
    var t0; function later() { clearTimeout(t0); t0 = setTimeout(drawPreview, 150); }
    drawVals(); drawStamp(); drawPreview(true);
    $('#sTitle').value = S.title;
    $('#sVals').addEventListener('input', later);

    // 저장 · 보내기
    async function save(send) {
      if (!S.name) { toast('받는 분 이름을 적어 주세요', true); $('#sName').focus(); return; }
      if (!S.title.trim()) { toast('계약 제목을 적어 주세요', true); $('#sTitle').focus(); return; }
      if (send) {
        if (!S.due || S.due < ymd()) { toast('서명 기한을 오늘 이후로 정해 주세요', true); $('#sDue').focus(); return; }
        var empty = S.tpl.kind === 'pdf' ? [] : CC.placeholders(S.tpl.body).filter(function (k) { return !String(S.values[k] || '').trim(); });
        if (empty.length && !(await O.confirm('빈 자리가 ' + empty.length + '개 있어요', empty.join(' · ') + ' — 빈칸으로 둔 채 보낼까요?', '그대로 보내기'))) return;
        if (S.stamp && !D.stamp && !(await O.confirm('도장 이미지가 없어요', '우리 쪽 서명 없이 보낼까요?', '그대로 보내기'))) return;
      }
      var btn = send ? $('#sSend') : $('#sDraft'); btn.disabled = true;
      try {
        var isNew = !draft;
        var id = draft ? draft.id : uuid();
        var row = {
          id: id, kind: 'sent', template_id: D.mode === 'demo' && /^demo/.test(S.tpl.id) ? null : S.tpl.id, title: S.title.trim().slice(0, 200),
          status: send ? 'sent' : 'draft', recipient_name: S.name, recipient_phone: S.phone || null, recipient_email: S.email || null, seller_ref: S.seller || null,
          doc_kind: S.tpl.kind, body: S.tpl.kind === 'pdf' ? null : CC.fill(S.tpl.body, S.values), fields: S.tpl.fields || [], page_count: S.tpl.page_count || null,
          fill_values: S.values, our_sign: S.stamp ? D.stamp : null, memo: S.memo || null, due_at: dueIso(S.due)
        };
        if (D.mode === 'demo') row.template_id = S.tpl.id;
        if (isNew) row.token = hex(32);
        if (send) {
          row.sent_at = new Date().toISOString();
          if (S.tpl.kind === 'pdf') {
            row.pdf_path = 'docs/' + id + '.pdf';
            await copyFile(S.tpl.pdf_path, row.pdf_path);
            row.doc_url = await viewUrl(row.pdf_path, (new Date(row.due_at) - Date.now()) / 1000 + 30 * 86400);   // 기한 + 30일 동안 열림
          }
        }
        var saved = await saveRow(row, isNew);
        if (D.mode === 'demo') saved = D.rows[id];
        if (isNew) await addEvent(id, 'created');
        if (send) { await addEvent(id, 'sent'); D.rows[id] = Object.assign(D.rows[id] || {}, row); }
        draft = saved;
        if (!send) { toast('임시 저장했어요'); history.replaceState(null, '', '#/contract/new?draft=' + encodeURIComponent(id)); return; }
        linkModal(saved.token ? saved : Object.assign({}, saved, { token: row.token }), true);
      } catch (e) { fail(e, send ? '계약을 보내지 못했어요' : '임시 저장하지 못했어요'); }
      finally { btn.disabled = false; }
    }
    $('#sDraft').onclick = function () { save(false); };
    $('#sSend').onclick = function () { save(true); };
  }

  function linkModal(c, fresh) {
    var url = signUrl(c);
    var body = document.createElement('div');
    body.className = 'm-contract-linkbox';
    body.innerHTML = (fresh ? '<div class="done-ic">' + icon('check') + '</div><h3>서명 링크가 만들어졌어요</h3>' : '') +
      '<p class="muted">' + esc(c.recipient_name || '') + ' 님에게 이 링크를 카톡 · 문자로 보내 주세요. 자동으로 보내지 않아요.</p>' +
      '<div class="urlbox"><input class="input" readonly value="' + esc(url) + '"><button class="btn pri" type="button" data-cp>' + icon('copy') + '복사</button></div>' +
      '<div class="m-contract-msg"><label class="small muted">함께 보낼 글 (복사해서 쓰세요)</label><textarea class="input" readonly>' + esc(msgText(c, url)) + '</textarea><button class="btn sm" type="button" data-cpm>' + icon('copy') + '글까지 복사</button></div>' +
      (D.mode === 'demo' ? '<p class="notice">' + icon('alert') + '예시 데이터라 이 링크는 실제로 열리지 않아요. 시연은 brightbeed.kr/sign/?t=demo</p>' : '');
    $('[data-cp]', body).onclick = async function () { toast((await copyText(url)) ? '서명 링크를 복사했어요' : '복사하지 못했어요'); };
    $('[data-cpm]', body).onclick = async function () { toast((await copyText(msgText(c, url))) ? '안내 글과 링크를 복사했어요' : '복사하지 못했어요'); };
    O.modal({
      title: fresh ? '계약 보내기' : '서명 링크', body: body,
      actions: [{ label: '계약 보기', onClick: function (close) { close(); O.go('contract/' + c.id); } }, { label: '닫기', primary: true, onClick: function (close) { close(); if (fresh) O.go('contract/' + c.id); } }]
    });
  }
  function msgText(c, url) {
    return '안녕하세요, 브라이트비드입니다.\n「' + c.title + '」 계약서를 보내 드려요.\n아래 링크에서 내용을 확인하시고 ' + (c.due_at ? korDate(c.due_at) + '까지 ' : '') + '서명 부탁드립니다.\n' + url;
  }
  function fieldEl(CC, f, c) {
    var d = document.createElement('div');
    var v = CC.fieldValue(f, c);
    d.className = 'cc-f ' + (f.who === 'us' ? 'ours' : 'mine') + (v ? ' has' : '');
    d.style.left = f.x * 100 + '%'; d.style.top = f.y * 100 + '%'; d.style.width = f.w * 100 + '%'; d.style.height = f.h * 100 + '%';
    d.innerHTML = f.type === 'sign' && v ? '<img src="' + esc(v) + '" alt="">' : v ? '<span>' + esc(v) + '</span>' : '<em>' + esc(f.label || CC.TYPE_LABEL[f.type]) + '</em>';
    return d;
  }

  /* =====================================================================
     3) 계약 상세 · 진행 기록 · 완료 PDF · 취소
     ===================================================================== */
  async function renderDetail(el, id) {
    var CC = await core();
    var c = await getRow(id);
    if (!c) { el.innerHTML = '<a class="back m-contract-back" href="#/contract">' + icon('chev') + '보낸 계약</a><div class="card empty"><b>계약을 찾지 못했어요</b>지워졌거나 주소가 바뀌었어요</div>'; return; }
    if (c.kind === 'received') { O.go('contract-in'); return; }
    var ev = await getEvents(id);
    var st = stateOf(c);
    var tpl = D.tpls.find(function (t) { return t.id === c.template_id; });
    var acts = [];
    if (st === 'sent') acts.push('<button class="btn pri" type="button" id="dLink">' + icon('link') + '서명 링크</button>');
    if (st === 'signed') acts.push('<button class="btn pri" type="button" id="dPdf">' + icon('down') + '완료 PDF 받기</button>');
    if (st === 'draft') acts.push('<a class="btn pri" href="#/contract/new?draft=' + encodeURIComponent(c.id) + '">' + icon('edit') + '이어서 작성</a>');
    if (st === 'sent' || st === 'expired' || st === 'draft') acts.push('<button class="btn" type="button" id="dCancel">' + icon('ban') + '취소</button>');
    if (st === 'expired' || st === 'canceled') acts.push('<button class="btn" type="button" id="dAgain">' + icon('send') + '같은 내용으로 다시 보내기</button>');

    var EVN = { created: '만듦', sent: '보냄 (서명 링크 만듦)', viewed: '받는 분이 열어 봄', signed: '서명 완료', canceled: '취소', pdf: '완료 PDF 저장', note: '메모' };
    el.innerHTML =
      '<a class="back m-contract-back" href="#/contract">' + icon('chev') + '보낸 계약</a>' +
      '<div class="head"><div><h1>' + esc(c.title) + ' ' + badge(st) + '</h1><p>' + esc(c.recipient_name || '') + (tpl ? ' · 템플릿: ' + esc(tpl.title) : '') + '</p></div><div class="acts">' + acts.join('') + '</div></div>' +
      '<div class="m-contract-detail">' +
      '<div class="m-contract-col">' +
      '<section class="card m-contract-sec"><h3>계약 정보</h3><div class="kv">' +
      kv('수신자', esc(c.recipient_name || '–')) + kv('연락처', esc(c.recipient_phone || '–')) + kv('이메일', esc(c.recipient_email || '–')) +
      kv('발송일', dt(c.sent_at)) + kv('서명 기한', c.due_at ? dOnly(c.due_at) + (st === 'expired' ? ' <span class="badge bad">지남</span>' : '') : '–') +
      kv('처음 열람', dt(c.viewed_at)) + kv('완료일', dt(c.signed_at)) + kv('서명한 분', esc(c.signer_name || '–')) +
      kv('서명 IP (일부)', esc(c.signer_ip || '–') + (c.signer_ua ? '<div class="muted small">' + esc(device(c.signer_ua)) + '</div>' : '')) +
      (c.canceled_at ? kv('취소한 때', dt(c.canceled_at)) : '') + kv('메모', esc(c.memo || '–')) + '</div>' +
      (st === 'sent' ? '<div class="urlbox m-contract-url"><input class="input" readonly value="' + esc(signUrl(c)) + '"><button class="btn" type="button" id="dCopy">' + icon('copy') + '복사</button></div>' : '') +
      '</section>' +
      '<section class="card m-contract-sec"><h3>진행 기록</h3><ol class="m-contract-tl">' +
      (ev.length ? ev.map(function (e) {
        return '<li class="k-' + esc(e.kind) + '"><b>' + esc(EVN[e.kind] || e.kind) + '</b><span class="muted small">' + dt(e.created_at) +
          (e.ip ? ' · IP ' + esc(e.ip) : '') + (e.ua ? ' · ' + esc(device(e.ua)) : '') + (e.memo && e.kind === 'signed' ? ' · ' + esc(e.memo) + ' 님' : '') + '</span></li>';
      }).join('') : '<li class="muted">기록이 없어요</li>') + '</ol></section>' +
      (c.sign_image ? '<section class="card m-contract-sec"><h3>받은 서명</h3><div class="m-contract-sig"><img src="' + esc(c.sign_image) + '" alt="서명"></div></section>' : '') +
      '</div>' +
      '<div class="m-contract-col"><section class="card m-contract-sec m-contract-docsec"><h3>계약서</h3><div class="m-contract-prevbody" id="dDoc"></div></section></div>' +
      '</div>';

    var docBox = $('#dDoc');
    if (c.doc_kind === 'pdf') {
      docBox.innerHTML = '<div class="empty small">PDF 를 그리고 있어요…</div>';
      try {
        await CC.renderPdf(await getFile(c.pdf_path || (tpl && tpl.pdf_path)), docBox, {
          width: Math.max(280, docBox.clientWidth - 24),
          onPage: function (layer, pg) { (c.fields || []).filter(function (f) { return (f.page || 1) === pg; }).forEach(function (f) { layer.appendChild(fieldEl(CC, f, c)); }); }
        });
      } catch (e) { docBox.innerHTML = '<div class="empty"><b>PDF 를 열지 못했어요</b>' + esc(e.message || '') + '</div>'; }
    } else docBox.innerHTML = CC.textDocHtml(c, {});

    if ($('#dLink')) $('#dLink').onclick = function () { linkModal(c, false); };
    if ($('#dCopy')) $('#dCopy').onclick = async function () { toast((await copyText(signUrl(c))) ? '서명 링크를 복사했어요' : '복사하지 못했어요'); };
    if ($('#dCancel')) $('#dCancel').onclick = async function () {
      if (!(await O.confirm('이 계약을 취소할까요?', '서명 링크가 더는 열리지 않아요. 받는 분에게는 따로 알려 주세요.', '계약 취소'))) return;
      try {
        await saveRow({ id: c.id, status: 'canceled', canceled_at: new Date().toISOString() }, false);
        await addEvent(c.id, 'canceled'); toast('계약을 취소했어요'); O.refresh();
      } catch (e) { fail(e, '취소하지 못했어요'); }
    };
    if ($('#dAgain')) $('#dAgain').onclick = async function () {
      try {
        var nid = uuid();
        var copy = { id: nid, token: hex(32), kind: 'sent', template_id: c.template_id, title: c.title, status: 'draft', recipient_name: c.recipient_name, recipient_phone: c.recipient_phone, recipient_email: c.recipient_email, seller_ref: c.seller_ref, doc_kind: c.doc_kind, body: c.body, fields: c.fields, fill_values: c.fill_values, page_count: c.page_count, our_sign: c.our_sign, memo: c.memo, due_at: dueIso(ymd(Date.now() + 7 * 864e5)) };
        await saveRow(copy, true); await addEvent(nid, 'created', '다시 보내기');
        O.go('contract/new?draft=' + encodeURIComponent(nid));
      } catch (e) { fail(e, '새 계약을 만들지 못했어요'); }
    };
    if ($('#dPdf')) $('#dPdf').onclick = async function () {
      var b = this; b.disabled = true; var label = b.innerHTML; b.textContent = 'PDF 를 만들고 있어요…';
      try {
        var name = CC.safeName(c.title) + '_서명완료.pdf', bytes;
        if (c.signed_pdf_path) bytes = await getFile(c.signed_pdf_path).catch(function () { return null; });
        if (!bytes) {
          var orig = c.doc_kind === 'pdf' ? await getFile(c.pdf_path) : null;
          bytes = await CC.buildPdf(c, { pdfBytes: orig });
          var path = 'signed/' + c.id + '.pdf';
          try {
            await putFile(path, new Blob([bytes], { type: 'application/pdf' }));
            await saveRow({ id: c.id, signed_pdf_path: path }, false); c.signed_pdf_path = path;
            await addEvent(c.id, 'pdf');
          } catch (e) { console.warn('[contract] 완료 PDF 저장', e); toast('PDF 는 받았지만 보관함에 저장하지 못했어요', true); }
        }
        CC.downloadBytes(bytes, name);
      } catch (e) { fail(e, 'PDF 를 만들지 못했어요'); }
      finally { b.disabled = false; b.innerHTML = label; }
    };
  }
  function kv(k, v) { return '<div>' + esc(k) + '</div><div>' + v + '</div>'; }

  /* =====================================================================
     4) 템플릿 목록 · 글 양식 편집 · PDF 칸 배치
     ===================================================================== */
  function renderTemplates(el, p) {
    if (p.path[1]) return guard(el, function () { return renderTplEditor(el, p.path[1]); });
    guard(el, async function () {
      var CC = await core();
      el.innerHTML =
        '<div class="head"><div><h1>템플릿</h1><p>기본 공구 계약 양식으로 시작하거나, 가진 계약서 PDF 를 올려 서명 칸을 놓아요.</p></div>' +
        '<div class="acts"><button class="btn" type="button" id="tNewText">' + icon('plus') + '글 양식 새로</button>' +
        '<label class="btn pri">' + icon('file') + 'PDF 템플릿 올리기<input type="file" id="tPdf" accept="application/pdf" hidden></label></div></div>' +
        '<div class="m-contract-tpls" id="tList"></div>';
      $('#tList').innerHTML = D.tpls.map(function (t) {
        var n = t.kind === 'pdf' ? (t.fields || []).length + '개 칸 · ' + (t.page_count || '?') + '쪽' : CC.placeholders(t.body).length + '개 자리';
        var used = D.list.filter(function (c) { return c.template_id === t.id; }).length;
        return '<div class="card m-contract-tpl"><div class="m-contract-tplic ' + t.kind + '">' + icon(t.kind === 'pdf' ? 'file' : 'edit') + '<span>' + (t.kind === 'pdf' ? 'PDF' : '글 양식') + '</span></div>' +
          '<div class="m-contract-tplb"><b>' + esc(t.title) + '</b>' + (t.is_default ? ' <span class="badge pri">기본</span>' : '') +
          '<div class="muted small">' + n + ' · 보낸 계약 ' + used + '건 · ' + dOnly(t.updated_at || t.created_at) + ' 고침</div></div>' +
          '<div class="m-contract-tpla"><a class="btn sm" href="#/contract-tpl/' + esc(t.id) + '">' + icon('edit') + (t.kind === 'pdf' ? '칸 배치' : '편집') + '</a>' +
          '<a class="btn sm pri" href="#/contract/new?tpl=' + esc(t.id) + '">' + icon('send') + '이 양식으로 보내기</a>' +
          (t.is_default ? '' : '<button class="btn sm ghost" type="button" data-del="' + esc(t.id) + '" title="지우기">' + icon('trash') + '</button>') + '</div></div>';
      }).join('') || '<div class="card empty"><b>템플릿이 없어요</b></div>';
      $$('#tList [data-del]').forEach(function (b) {
        b.onclick = async function () {
          var t = D.tpls.find(function (x) { return x.id === b.dataset.del; });
          if (!(await O.confirm('「' + t.title + '」 템플릿을 지울까요?', '이미 보낸 계약은 그대로 남아요.', '지우기'))) return;
          try { await delTpl(t); toast('템플릿을 지웠어요'); O.refresh(); } catch (e) { fail(e, '지우지 못했어요'); }
        };
      });
      $('#tNewText').onclick = async function () {
        try { var t = await saveTpl({ title: '새 계약 양식', kind: 'text', body: CC.DEFAULT_TEMPLATE.body, fields: [] }); O.go('contract-tpl/' + t.id); }
        catch (e) { fail(e, '양식을 만들지 못했어요'); }
      };
      $('#tPdf').onchange = async function () {
        var f = this.files[0]; this.value = ''; if (!f) return;
        if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) { toast('PDF 파일만 올릴 수 있어요', true); return; }
        if (f.size > 20 * 1048576) { toast('20MB 이하 PDF 만 올릴 수 있어요', true); return; }
        toast('PDF 를 올리고 있어요…');
        try {
          var bytes = await f.arrayBuffer();
          var pages = await CC.pageCount(bytes);
          var path = 'templates/' + uuid() + '.pdf';
          await putFile(path, new Blob([bytes], { type: 'application/pdf' }));
          var t = await saveTpl({ title: f.name.replace(/\.pdf$/i, '').slice(0, 200) || 'PDF 계약서', kind: 'pdf', pdf_path: path, page_count: pages, fields: [] });
          toast('올렸어요 — 이제 서명 칸을 놓아 주세요'); O.go('contract-tpl/' + t.id);
        } catch (e) { fail(e, 'PDF 를 올리지 못했어요'); }
      };
    });
  }

  async function renderTplEditor(el, id) {
    var CC = await core();
    var t = D.tpls.find(function (x) { return x.id === id; });
    if (!t) { el.innerHTML = '<a class="back m-contract-back" href="#/contract-tpl">' + icon('chev') + '템플릿</a><div class="card empty"><b>템플릿을 찾지 못했어요</b></div>'; return; }
    var T = JSON.parse(JSON.stringify(t)); T.fields = T.fields || [];
    var dirty = false;
    var head = '<a class="back m-contract-back" href="#/contract-tpl">' + icon('chev') + '템플릿</a>' +
      '<div class="head"><div><h1>' + (T.kind === 'pdf' ? 'PDF 칸 배치' : '글 양식 편집') + '</h1><p>' + (T.kind === 'pdf' ? '칸을 PDF 위로 끌어다 놓고, 모서리를 끌어 크기를 맞춰요.' : '{{셀러명}} 처럼 쓴 자리는 계약 보낼 때 채워요. 끝에 갑 · 을 서명 칸이 저절로 붙어요.') + '</p></div>' +
      '<div class="acts"><a class="btn" href="#/contract/new?tpl=' + esc(T.id) + '">' + icon('send') + '이 양식으로 보내기</a><button class="btn pri" type="button" id="eSave">' + icon('check') + '저장</button></div></div>' +
      '<div class="field m-contract-titlef"><label>템플릿 이름</label><input class="input" id="eTitle" maxlength="200" value="' + esc(T.title) + '"></div>';
    function markDirty() { dirty = true; }

    if (T.kind !== 'pdf') {
      el.innerHTML = head +
        '<div class="m-contract-send"><div class="m-contract-form"><section class="card m-contract-sec"><h3>본문</h3>' +
        '<div class="m-contract-phs" id="ePhs"></div>' +
        '<textarea class="input m-contract-body" id="eBody" spellcheck="false">' + esc(T.body || '') + '</textarea>' +
        (T.is_default ? '<button class="btn sm ghost" type="button" id="eReset">기본 양식 처음 글로 되돌리기</button>' : '') + '</section></div>' +
        '<aside class="m-contract-preview"><div class="m-contract-prevh">미리보기</div><div class="m-contract-prevbody" id="ePrev"></div></aside></div>';
      var ta = $('#eBody');
      var drawPh = function () {
        var used = CC.placeholders(ta.value);
        var all = PH_SUGGEST.concat(used.filter(function (k) { return PH_SUGGEST.indexOf(k) < 0; }));
        $('#ePhs').innerHTML = '<span class="muted small">자리 넣기:</span>' + all.map(function (k) { return '<button type="button" class="chip' + (used.indexOf(k) >= 0 ? ' on' : '') + '" data-ph="' + esc(k) + '">{{' + esc(k) + '}}</button>'; }).join('') +
          '<button type="button" class="chip" data-ph="">+ 새 자리</button>';
        $$('#ePhs [data-ph]').forEach(function (b) {
          b.onmousedown = function (e) { e.preventDefault(); };
          b.onclick = function () {
            var k = b.dataset.ph || (window.prompt('새 자리 이름 (예: 브랜드명)') || '').trim().replace(/[{}]/g, '');
            if (!k) return;
            var s = ta.selectionStart, e2 = ta.selectionEnd, ins = '{{' + k + '}}';
            ta.value = ta.value.slice(0, s) + ins + ta.value.slice(e2); ta.selectionStart = ta.selectionEnd = s + ins.length; ta.focus(); upd();
          };
        });
      };
      var upd = function () { markDirty(); T.body = ta.value; drawPh(); $('#ePrev').innerHTML = CC.textDocHtml({ title: $('#eTitle').value, body: T.body }, { signHere: true }); };
      ta.oninput = upd; drawPh(); $('#ePrev').innerHTML = CC.textDocHtml({ title: T.title, body: T.body }, { signHere: true });
      $('#eTitle').oninput = function () { markDirty(); $('#ePrev .cc-title').textContent = this.value; };
      if ($('#eReset')) $('#eReset').onclick = async function () { if (await O.confirm('처음 글로 되돌릴까요?', '지금 고친 본문은 사라져요.', '되돌리기')) { ta.value = CC.DEFAULT_TEMPLATE.body; upd(); } };
    } else {
      el.innerHTML = head +
        '<div class="m-contract-place">' +
        '<aside class="card m-contract-palette"><h3>칸 놓기</h3><p class="muted small">끌어서 PDF 위에 놓거나 눌러서 첫 쪽에 넣어요.</p>' +
        '<div class="m-contract-pgroup"><b>받는 분</b>' + pal('recipient', 'sign', '서명') + pal('recipient', 'name', '이름') + pal('recipient', 'date', '서명 날짜') + pal('recipient', 'text', '글 칸') + '</div>' +
        '<div class="m-contract-pgroup"><b>우리 (브라이트비드)</b>' + pal('us', 'sign', '도장') + pal('us', 'name', '상호') + pal('us', 'date', '날짜') + pal('us', 'text', '글 칸') + '</div>' +
        '<div class="m-contract-props" id="eProps"><p class="muted small">칸을 누르면 여기서 이름 · 누가 채울지 바꿔요.</p></div>' +
        '<div class="muted small" id="eCount"></div></aside>' +
        '<div class="m-contract-pdfwrap"><div id="ePdf" class="m-contract-pdf"><div class="card empty"><b>PDF 를 그리고 있어요…</b></div></div></div></div>';
      var sel = null, pdfBox = $('#ePdf');
      try {
        await CC.renderPdf(await getFile(T.pdf_path), pdfBox, { width: Math.min(860, Math.max(300, pdfBox.clientWidth)), onPage: function () {} });
      } catch (e) { pdfBox.innerHTML = '<div class="card empty"><b>PDF 를 열지 못했어요</b>' + esc(e.message || '') + '</div>'; }
      var drawFields = function () {
        $$('.cc-layer', pdfBox).forEach(function (layer) {
          var pg = +layer.parentNode.dataset.page; layer.innerHTML = '';
          T.fields.filter(function (f) { return (f.page || 1) === pg; }).forEach(function (f) { layer.appendChild(editBox(f)); });
        });
        $('#eCount').textContent = '놓은 칸 ' + T.fields.length + '개 (받는 분 서명 ' + T.fields.filter(function (f) { return f.who !== 'us' && f.type === 'sign'; }).length + '개)';
        drawProps();
      };
      var editBox = function (f) {
        var d = document.createElement('div');
        d.className = 'm-contract-f ' + (f.who === 'us' ? 'ours' : 'mine') + (sel === f.id ? ' sel' : '');
        d.style.left = f.x * 100 + '%'; d.style.top = f.y * 100 + '%'; d.style.width = f.w * 100 + '%'; d.style.height = f.h * 100 + '%';
        d.innerHTML = '<span>' + esc(f.label || CC.TYPE_LABEL[f.type]) + '</span><button type="button" class="m-contract-fx" title="지우기">✕</button><i class="m-contract-rs"></i>';
        d.addEventListener('pointerdown', function (e) {
          if (e.target.closest('.m-contract-fx')) return;
          e.preventDefault(); sel = f.id; $$('.m-contract-f.sel', pdfBox).forEach(function (x) { x.classList.remove('sel'); }); d.classList.add('sel'); drawProps();
          var layer = d.parentNode, r = layer.getBoundingClientRect(), resize = e.target.classList.contains('m-contract-rs');
          var sx = e.clientX, sy = e.clientY, o = { x: f.x, y: f.y, w: f.w, h: f.h };
          d.setPointerCapture(e.pointerId);
          d.onpointermove = function (m) {
            var dx = (m.clientX - sx) / r.width, dy = (m.clientY - sy) / r.height;
            if (resize) { f.w = clamp(o.w + dx, 0.03, 1 - f.x); f.h = clamp(o.h + dy, 0.015, 1 - f.y); }
            else { f.x = clamp(o.x + dx, 0, 1 - f.w); f.y = clamp(o.y + dy, 0, 1 - f.h); }
            d.style.left = f.x * 100 + '%'; d.style.top = f.y * 100 + '%'; d.style.width = f.w * 100 + '%'; d.style.height = f.h * 100 + '%';
            markDirty();
          };
          d.onpointerup = function () { d.onpointermove = d.onpointerup = null; };
        });
        $('.m-contract-fx', d).onclick = function () { T.fields = T.fields.filter(function (x) { return x !== f; }); if (sel === f.id) sel = null; markDirty(); drawFields(); };
        return d;
      };
      var drawProps = function () {
        var f = T.fields.find(function (x) { return x.id === sel; }), box = $('#eProps');
        if (!f) { box.innerHTML = '<p class="muted small">칸을 누르면 여기서 이름 · 누가 채울지 바꿔요.</p>'; return; }
        box.innerHTML = '<div class="field"><label>칸 이름</label><input class="input" id="pLabel" maxlength="40" value="' + esc(f.label || '') + '"></div>' +
          '<div class="row2"><div class="field"><label>누가</label><select class="input" id="pWho"><option value="recipient">받는 분</option><option value="us">우리</option></select></div>' +
          '<div class="field"><label>종류</label><select class="input" id="pType"><option value="sign">서명</option><option value="name">이름</option><option value="date">날짜</option><option value="text">글</option></select></div></div>' +
          '<div class="muted small">' + f.page + '쪽</div>';
        $('#pWho').value = f.who; $('#pType').value = f.type;
        $('#pLabel').oninput = function () { f.label = this.value; markDirty(); var b = $('.m-contract-f.sel span', pdfBox); if (b) b.textContent = f.label || CC.TYPE_LABEL[f.type]; };
        $('#pWho').onchange = function () { f.who = this.value; markDirty(); drawFields(); };
        $('#pType').onchange = function () { f.type = this.value; markDirty(); drawFields(); };
      };
      var addField = function (who, type, page, cx, cy) {
        var size = type === 'sign' ? { w: 0.22, h: 0.07 } : type === 'text' ? { w: 0.3, h: 0.03 } : { w: 0.2, h: 0.03 };
        var lbl = { recipient: { sign: '받는 분 서명', name: '받는 분 이름', date: '서명 날짜', text: '받는 분 입력' }, us: { sign: '브라이트비드 도장', name: '상호', date: '날짜', text: '우리 입력' } }[who][type];
        var f = { id: 'f' + hex(4), type: type, who: who, label: lbl, page: page || 1, w: size.w, h: size.h };
        f.x = clamp((cx == null ? 0.5 : cx) - size.w / 2, 0, 1 - size.w); f.y = clamp((cy == null ? 0.5 : cy) - size.h / 2, 0, 1 - size.h);
        for (var guardN = 0; guardN < 20 && T.fields.some(function (o) { return o.page === f.page && Math.abs(o.x - f.x) < 0.03 && Math.abs(o.y - f.y) < 0.03; }); guardN++) {
          f.y = f.y + f.h + 0.012 > 1 - f.h ? 0.02 : f.y + f.h + 0.012;     // 같은 곳에 겹치지 않게 아래로
        }
        T.fields.push(f); sel = f.id; markDirty(); drawFields();
      };
      // 팔레트: 끌어서 놓기 또는 누르기
      $$('.m-contract-pal').forEach(function (b) {
        b.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          var ghost = null, sx = e.clientX, sy = e.clientY, moved = false;
          var move = function (m) {
            if (!moved && Math.abs(m.clientX - sx) + Math.abs(m.clientY - sy) < 6) return;
            moved = true;
            if (!ghost) { ghost = document.createElement('div'); ghost.className = 'm-contract-ghost ' + (b.dataset.who === 'us' ? 'ours' : 'mine'); ghost.textContent = b.textContent; document.body.appendChild(ghost); }
            ghost.style.left = m.clientX + 'px'; ghost.style.top = m.clientY + 'px';
          };
          var up = function (u) {
            window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
            if (ghost) ghost.remove();
            if (!moved) {        // 누르기: 지금 보이는 쪽 가운데
              var pages = $$('.cc-page', pdfBox), vis = pages.find(function (pg) { var r = pg.getBoundingClientRect(); return r.bottom > 120; }) || pages[0];
              if (vis) addField(b.dataset.who, b.dataset.type, +vis.dataset.page, 0.5, clamp((window.innerHeight / 2 - vis.getBoundingClientRect().top) / vis.getBoundingClientRect().height, 0.05, 0.95));
              return;
            }
            var hit = document.elementFromPoint(u.clientX, u.clientY), pg = hit && hit.closest && hit.closest('.cc-page');
            if (!pg || !pdfBox.contains(pg)) { toast('PDF 쪽 위에 놓아 주세요', true); return; }
            var r = pg.getBoundingClientRect();
            addField(b.dataset.who, b.dataset.type, +pg.dataset.page, (u.clientX - r.left) / r.width, (u.clientY - r.top) / r.height);
          };
          window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
        });
      });
      drawFields();
      $('#eTitle').oninput = markDirty;
    }

    $('#eSave').onclick = async function () {
      T.title = $('#eTitle').value.trim();
      if (!T.title) { toast('템플릿 이름을 적어 주세요', true); return; }
      if (T.kind === 'pdf' && !T.fields.some(function (f) { return f.who !== 'us' && f.type === 'sign'; }) &&
        !(await O.confirm('받는 분 서명 칸이 없어요', '이대로 저장할까요? 서명은 확인서 장에만 남아요.', '그대로 저장'))) return;
      try { await saveTpl(T); dirty = false; toast('템플릿을 저장했어요'); } catch (e) { fail(e, '템플릿을 저장하지 못했어요'); }
    };
    window.addEventListener('hashchange', function warn() {
      window.removeEventListener('hashchange', warn);
      if (dirty) toast('템플릿에 저장하지 않은 변경이 있었어요', true);
    });
  }
  function pal(who, type, label) { return '<button type="button" class="m-contract-pal ' + (who === 'us' ? 'ours' : 'mine') + '" data-who="' + who + '" data-type="' + type + '">' + esc(label) + '</button>'; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* =====================================================================
     5) 받은 계약 (밖에서 받은 계약서 PDF 보관)
     ===================================================================== */
  var RS = { q: '' };
  function renderReceived(el) {
    guard(el, function () {
      var rows = function () {
        return D.list.filter(function (c) { return c.kind === 'received' && (!RS.q || ((c.title || '') + ' ' + (c.recipient_name || '') + ' ' + (c.memo || '')).toLowerCase().indexOf(RS.q) >= 0); });
      };
      el.innerHTML =
        '<div class="head"><div><h1>받은 계약</h1><p>다른 곳에서 받은 계약서(종이 스캔 · PDF)를 비공개 보관함에 모아 둬요.</p></div>' +
        '<div class="acts"><button class="btn pri" type="button" id="rAdd">' + icon('plus') + '받은 계약 올리기</button></div></div>' +
        '<div class="card" id="rTable"></div>';
      O.onSearch(function (q) { RS.q = q; draw(); }, '계약 제목 · 상대 검색');
      function draw() {
        var list = rows();
        $('#rTable').innerHTML = list.length ? '<div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>계약 제목</th><th>상대</th><th>계약일</th><th>메모</th><th class="r"></th></tr></thead><tbody>' +
          list.map(function (c) {
            return '<tr><td data-l="계약 제목"><b>' + esc(c.title) + '</b></td><td data-l="상대">' + esc(c.recipient_name || '–') + '</td><td data-l="계약일" class="nowrap">' + dOnly(c.signed_at) + '</td>' +
              '<td data-l="메모">' + esc(c.memo || '') + '</td><td class="r nowrap" data-l=""><button class="btn sm" type="button" data-open="' + esc(c.id) + '">' + icon('eye') + '열기</button></td></tr>';
          }).join('') + '</tbody></table></div>' : '<div class="empty"><b>받은 계약이 없어요</b>[받은 계약 올리기] 로 PDF 를 보관해요</div>';
        $$('#rTable [data-open]').forEach(function (b) {
          b.onclick = async function () {
            var c = D.list.find(function (x) { return x.id === b.dataset.open; });
            if (!c.signed_pdf_path) { toast('파일이 없어요 (예시 데이터)', true); return; }
            var w = window.open('', '_blank');
            try { var u = await viewUrl(c.signed_pdf_path, 600); if (w) w.location = u; else location.href = u; }
            catch (e) { if (w) w.close(); fail(e, '파일을 열지 못했어요'); }
          };
        });
      }
      draw();
      $('#rAdd').onclick = function () {
        var body = document.createElement('div');
        body.innerHTML = '<div class="field"><label>계약 제목<span class="req">*</span></label><input class="input" name="title" maxlength="200"></div>' +
          '<div class="row2"><div class="field"><label>상대 (회사 · 사람)<span class="req">*</span></label><input class="input" name="who" maxlength="100"></div>' +
          '<div class="field"><label>계약일</label><input class="input" type="date" name="day" value="' + ymd() + '"></div></div>' +
          '<div class="field"><label>계약서 PDF<span class="req">*</span></label><input class="input" type="file" name="file" accept="application/pdf"></div>' +
          '<div class="field"><label>메모</label><textarea class="input" name="memo" maxlength="1000"></textarea></div>';
        O.modal({
          title: '받은 계약 올리기', body: body,
          actions: [{ label: '취소' }, {
            label: '올리기', primary: true, onClick: async function (close) {
              var g = function (n) { return body.querySelector('[name="' + n + '"]'); };
              var f = g('file').files[0];
              if (!g('title').value.trim() || !g('who').value.trim()) { toast('제목 · 상대를 적어 주세요', true); return; }
              if (!f) { toast('PDF 파일을 골라 주세요', true); return; }
              if (f.size > 20 * 1048576) { toast('20MB 이하 PDF 만 올릴 수 있어요', true); return; }
              try {
                var id = uuid(), path = 'received/' + id + '.pdf';
                await putFile(path, f);
                await saveRow({ id: id, token: hex(32), kind: 'received', title: g('title').value.trim(), status: 'signed', recipient_name: g('who').value.trim(), doc_kind: 'pdf', signed_at: g('day').value ? new Date(g('day').value + 'T12:00:00+09:00').toISOString() : new Date().toISOString(), signed_pdf_path: path, memo: g('memo').value.trim() || null }, true);
                close(); toast('받은 계약을 보관했어요'); draw();
              } catch (e) { fail(e, '올리지 못했어요'); }
            }
          }]
        });
      };
    });
  }

  /* ---------- 등록 ---------- */
  O.register({
    id: 'contract', group: 'contract', order: 10, title: '전자계약', icon: 'sign', routes: ['contract'], render: renderList,
    badge: function () { return D.mode ? D.list.filter(function (c) { return c.kind !== 'received' && stateOf(c) === 'expired'; }).length : 0; }
  });
  O.register({ id: 'contract-tpl', group: 'contract', order: 20, title: '계약 템플릿', icon: 'file', routes: ['contract-tpl'], render: renderTemplates });
  O.register({ id: 'contract-in', group: 'contract', order: 30, title: '받은 계약', icon: 'down', routes: ['contract-in'], render: renderReceived });
})();
