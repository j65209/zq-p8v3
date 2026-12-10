/* global BB */
/* 브라이트비드 전자계약 — 서명 페이지 (brightbeed.kr/sign/?t=<토큰>)
   토큰 함수(oc_public_view · oc_public_sign)로만 읽고 쓴다. ?t=demo 는 저장하지 않는 시연 모드. */
(function () {
  'use strict';
  var CC = window.ContractCore;
  var $ = function (id) { return document.getElementById(id); };
  var esc = CC.esc;
  var token = new URLSearchParams(location.search).get('t') || '';
  var DEMO = token === 'demo';
  var C = null;            // 계약
  var signTab = 'draw';
  var padDirty = false;
  var imageData = null;    // 올린 서명 이미지 (data URL)

  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toast.h); toast.h = setTimeout(function () { t.classList.remove('on'); }, 2600);
  }
  function setBadge(state) {
    var b = $('stateBadge'), map = { sent: ['서명 대기', 'warn'], signed: ['서명 완료', 'ok'], expired: ['기한 지남', 'bad'], canceled: ['취소됨', 'bad'] };
    if (!map[state]) { b.hidden = true; return; }
    b.textContent = (DEMO ? '시연 · ' : '') + map[state][0]; b.className = 's-state ' + map[state][1]; b.hidden = false;
  }
  function msgView(icon, title, body) {
    $('main').innerHTML = '<div class="s-msg"><div class="s-msg-ic ' + icon + '">' + (icon === 'ok' ? '✓' : '!') + '</div><h1>' + esc(title) + '</h1><p>' + body + '</p></div>';
  }

  // ---------- 시연 계약 ----------
  function demoContract() {
    var due = new Date(Date.now() + 7 * 864e5);
    var values = { '셀러명': '김하늘 (@haneul.daily)', '셀러 연락처': '010-0000-0000', '상품명': '코페리 데일리 미니 크로스백', '공구 시작일': '2026년 12월 15일', '공구 종료일': '2026년 12월 21일', '수수료율': '20', '정산일': '2027년 1월 10일', '계약일': CC.korDate() };
    return {
      state: 'sent', title: '[시연] 공동구매 위탁 판매 계약서', recipient_name: '김하늘', doc_kind: 'text',
      body: CC.fill(CC.DEFAULT_TEMPLATE.body, values), fields: [], values: {}, our_sign: CC.demoStamp(),
      due_at: due.toISOString(), sent_at: new Date().toISOString(), id: 'demo'
    };
  }

  // ---------- 불러오기 ----------
  async function load() {
    if (!token) { msgView('bad', '링크가 올바르지 않아요', '받으신 서명 링크를 다시 확인해 주세요.'); return; }
    if (DEMO) { C = demoContract(); render(); return; }
    await (window.BB && BB.ready);
    if (!window.BB || !BB.sb) { msgView('bad', '연결할 수 없어요', '인터넷 연결을 확인한 뒤 새로고침해 주세요.'); return; }
    var r = await BB.sb.rpc('oc_public_view', { p_token: token });
    if (r.error) {
      console.warn('[sign]', r.error);
      msgView('bad', '잠시 뒤 다시 열어 주세요', '전자계약 서비스를 준비하고 있어요. 문제가 계속되면 담당자에게 알려 주세요.');
      return;
    }
    C = r.data || { state: 'invalid' };
    C.id = C.id || token.slice(0, 8);
    render();
  }

  function render() {
    setBadge(C.state);
    if (C.state === 'invalid') { msgView('bad', '링크가 올바르지 않아요', '이미 바뀌었거나 없는 계약이에요. 담당자에게 새 링크를 받아 주세요.'); return; }
    if (C.state === 'canceled') { msgView('bad', '취소된 계약이에요', '「' + esc(C.title) + '」 계약은 보낸 곳에서 취소했어요. 궁금한 점은 담당자에게 문의해 주세요.'); return; }
    if (C.state === 'expired') { msgView('bad', '서명 기한이 지났어요', '「' + esc(C.title) + '」 의 서명 기한(' + CC.korDate(C.due_at) + ')이 지났어요. 담당자에게 새 링크를 요청해 주세요.'); return; }
    var signed = C.state === 'signed';
    document.title = (C.title || '전자계약') + ' · 브라이트비드';
    var html = '';
    if (signed) {
      html += '<section class="s-done"><div class="s-msg-ic ok">✓</div><h1>서명이 완료되었어요</h1>' +
        '<p>' + CC.korDateTime(C.signed_at) + ' · ' + esc(C.signer_name || '') + ' 님</p>' +
        '<button class="s-btn pri" type="button" id="dlBtn">완료 계약서 PDF 받기</button>' +
        (DEMO ? '<p class="s-fine">시연 모드라 실제로 저장되지는 않았어요.</p>' : '<p class="s-fine">계약서 사본은 이 페이지에서 언제든 다시 받을 수 있어요.</p>') + '</section>';
    } else {
      html += '<section class="s-intro"><p class="s-from">브라이트비드에서 보낸 계약서</p><h1>' + esc(C.title) + '</h1>' +
        '<dl><div><dt>받는 분</dt><dd>' + esc(C.recipient_name || '-') + '</dd></div>' +
        '<div><dt>서명 기한</dt><dd>' + (C.due_at ? CC.korDate(C.due_at) + '까지' : '없음') + '</dd></div></dl>' +
        '<p class="s-guide">아래 계약 내용을 끝까지 읽고 맨 아래 <b>서명하기</b>를 눌러 주세요.</p></section>';
    }
    html += '<section class="s-docwrap" id="docWrap">' + (C.doc_kind === 'pdf' ? '<div class="s-pdf" id="pdfBox"><div class="s-loading"><div class="s-spin"></div><p>PDF 를 그리고 있어요</p></div></div>' : CC.textDocHtml(C, { signHere: !signed })) + '</section>';
    if (!signed) html += '<div class="s-bar"><div class="s-bar-in"><span>' + (C.due_at ? CC.korDate(C.due_at) + '까지 서명' : '서명해 주세요') + '</span><button class="s-btn pri" type="button" id="openSign">서명하기</button></div></div>';
    $('main').innerHTML = html;
    if (C.doc_kind === 'pdf') drawPdf();
    if ($('openSign')) $('openSign').onclick = openSheet;
    var here = document.querySelector('[data-sign-here]'); if (here && !signed) here.onclick = openSheet;
    if ($('dlBtn')) $('dlBtn').onclick = downloadPdf;
  }

  async function drawPdf() {
    var box = $('pdfBox');
    try {
      await CC.renderPdf(C.doc_url, box, {
        width: Math.min(box.clientWidth || 360, 900),
        onPage: function (layer, pageNo) {
          (C.fields || []).filter(function (f) { return (f.page || 1) === pageNo; }).forEach(function (f) {
            var d = document.createElement('div');
            var mine = f.who !== 'us', v = CC.fieldValue(f, C);
            d.className = 'cc-f ' + (mine ? 'mine' : 'ours') + (v ? ' has' : '');
            d.style.left = f.x * 100 + '%'; d.style.top = f.y * 100 + '%'; d.style.width = f.w * 100 + '%'; d.style.height = f.h * 100 + '%';
            if (f.type === 'sign' && v) d.innerHTML = '<img src="' + esc(v) + '" alt="">';
            else if (v) d.innerHTML = '<span>' + esc(v) + '</span>';
            else d.innerHTML = '<em>' + esc(f.label || CC.TYPE_LABEL[f.type]) + '</em>';
            if (mine && C.state === 'sent') d.onclick = openSheet;
            layer.appendChild(d);
          });
        }
      });
    } catch (e) {
      console.warn('[sign] pdf', e);
      box.innerHTML = '<div class="s-msg small"><p>계약서 PDF 를 열지 못했어요. 새로고침하거나 담당자에게 알려 주세요.</p></div>';
    }
  }

  // ---------- 서명 창 ----------
  function recipientTextFields() { return (C.fields || []).filter(function (f) { return f.who !== 'us' && f.type === 'text'; }); }
  function openSheet() {
    $('sheetBg').hidden = false; $('sheet').hidden = false;
    requestAnimationFrame(function () { $('sheet').classList.add('on'); $('sheetBg').classList.add('on'); });
    if (!$('signName').value) $('signName').value = C.recipient_name || '';
    var extra = recipientTextFields();
    $('extraFields').innerHTML = extra.map(function (f) {
      return '<label class="s-field"><span>' + esc(f.label || '입력 칸') + '<b>*</b></span><input data-fid="' + esc(f.id) + '" maxlength="200"></label>';
    }).join('');
    document.body.classList.add('s-noscroll');
    setTimeout(sizePad, 60);
  }
  function closeSheet() {
    $('sheet').classList.remove('on'); $('sheetBg').classList.remove('on');
    document.body.classList.remove('s-noscroll');
    setTimeout(function () { $('sheet').hidden = true; $('sheetBg').hidden = true; }, 220);
  }
  $('sheetClose').onclick = closeSheet; $('sheetBg').onclick = closeSheet;
  document.querySelectorAll('.s-tabs button').forEach(function (b) {
    b.onclick = function () {
      signTab = b.dataset.tab;
      document.querySelectorAll('.s-tabs button').forEach(function (x) { x.classList.toggle('on', x === b); });
      document.querySelectorAll('[data-pane]').forEach(function (p) { p.hidden = p.dataset.pane !== signTab; });
      if (signTab === 'draw') setTimeout(sizePad, 30);
    };
  });

  // 손 서명 캔버스
  var pad = $('pad'), pg = pad.getContext('2d'), drawing = false, last = null;
  function sizePad() {
    var r = pad.getBoundingClientRect(); if (!r.width) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var keep = padDirty ? pad.toDataURL() : null;
    pad.width = Math.round(r.width * dpr); pad.height = Math.round(r.height * dpr);
    pg.setTransform(dpr, 0, 0, dpr, 0, 0);
    pg.lineCap = 'round'; pg.lineJoin = 'round'; pg.strokeStyle = '#111827'; pg.lineWidth = 2.6;
    if (keep) { var im = new Image(); im.onload = function () { pg.drawImage(im, 0, 0, r.width, r.height); }; im.src = keep; }
  }
  function pt(e) { var r = pad.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  pad.addEventListener('pointerdown', function (e) { e.preventDefault(); drawing = true; last = pt(e); pad.setPointerCapture(e.pointerId); pg.beginPath(); pg.arc(last.x, last.y, 1.2, 0, Math.PI * 2); pg.fillStyle = '#111827'; pg.fill(); markDirty(); });
  pad.addEventListener('pointermove', function (e) {
    if (!drawing) return; e.preventDefault();
    var p = pt(e); pg.beginPath(); pg.moveTo(last.x, last.y);
    var mx = (last.x + p.x) / 2, my = (last.y + p.y) / 2; pg.quadraticCurveTo(last.x, last.y, mx, my); pg.lineTo(p.x, p.y); pg.stroke(); last = p;
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { pad.addEventListener(ev, function () { drawing = false; }); });
  function markDirty() { padDirty = true; $('padHint').hidden = true; }
  $('padClear').onclick = function () { pg.clearRect(0, 0, pad.width, pad.height); padDirty = false; $('padHint').hidden = false; };
  window.addEventListener('resize', function () { if (!$('sheet').hidden) sizePad(); });

  $('signFile').onchange = async function () {
    var f = this.files && this.files[0]; imageData = null; $('signPreview').hidden = true;
    if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { showErr('PNG · JPG · WEBP 이미지만 올릴 수 있어요.'); this.value = ''; return; }
    if (f.size > 1024 * 1024) { showErr('서명 이미지는 1MB 이하만 올릴 수 있어요. (지금 ' + (f.size / 1048576).toFixed(1) + 'MB)'); this.value = ''; return; }
    showErr('');
    var du = await CC.fileToDataUrl(f);
    imageData = f.type === 'image/webp' ? await CC.toPng(du, 900) : du;
    $('signPreview').src = imageData; $('signPreview').hidden = false;
    $('signFileLabel').textContent = f.name;
  };
  function showErr(m) { $('signErr').textContent = m; $('signErr').hidden = !m; }

  // 그린 서명 → 여백 자른 PNG
  function padPng() {
    var w = pad.width, h = pad.height, d = pg.getImageData(0, 0, w, h).data;
    var x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (var y = 0; y < h; y += 2) for (var x = 0; x < w; x += 2) { if (d[(y * w + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    if (x1 <= x0 || y1 <= y0) return null;
    var m = 12; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w, x1 + m); y1 = Math.min(h, y1 + m);
    var cv = document.createElement('canvas'), s = Math.min(1, 900 / (x1 - x0));
    cv.width = Math.round((x1 - x0) * s); cv.height = Math.round((y1 - y0) * s);
    cv.getContext('2d').drawImage(pad, x0, y0, x1 - x0, y1 - y0, 0, 0, cv.width, cv.height);
    return cv.toDataURL('image/png');
  }

  $('signSubmit').onclick = async function () {
    var btn = this;
    var name = $('signName').value.trim();
    if (!name) { showErr('이름을 적어 주세요.'); $('signName').focus(); return; }
    var vals = {}, missing = null;
    document.querySelectorAll('#extraFields input').forEach(function (inp) { var v = inp.value.trim(); if (!v && !missing) missing = inp; vals[inp.dataset.fid] = v; });
    if (missing) { showErr('빈 칸을 채워 주세요.'); missing.focus(); return; }
    var sig = signTab === 'draw' ? (padDirty ? padPng() : null) : imageData;
    if (!sig) { showErr(signTab === 'draw' ? '서명 칸에 서명해 주세요.' : '서명 이미지를 올려 주세요.'); return; }
    if (sig.length > 1450000) { showErr('서명 이미지가 너무 커요. 1MB 이하로 올려 주세요.'); return; }
    if (!$('agree').checked) { showErr('계약 내용 확인 · 전자서명 동의에 체크해 주세요.'); return; }
    showErr(''); btn.disabled = true; btn.textContent = '서명을 저장하고 있어요…';
    try {
      if (DEMO) {
        Object.assign(C, { state: 'signed', signer_name: name, sign_image: sig, signer_values: vals, signed_at: new Date().toISOString(), viewed_at: C.sent_at, signer_ip: '시연' });
      } else {
        var r = await BB.sb.rpc('oc_public_sign', { p_token: token, p_name: name, p_sign: sig, p_values: vals, p_agree: true });
        if (r.error) throw r.error;
        var j = r.data || {};
        if (!j.ok) {
          var why = { expired: '서명 기한이 지났어요.', canceled: '취소된 계약이에요.', signed: '이미 서명한 계약이에요.', size: '서명 이미지가 너무 커요.', name: '이름을 확인해 주세요.', sign: '서명을 다시 해 주세요.' }[j.error] || '서명을 저장하지 못했어요.';
          throw new Error(why);
        }
        var keepId = C.id; C = j; C.id = keepId;
      }
      closeSheet(); window.scrollTo(0, 0); render(); toast('서명이 완료되었어요');
    } catch (e) {
      showErr((e && e.message) || '서명을 저장하지 못했어요. 잠시 뒤 다시 해 주세요.');
    } finally { btn.disabled = false; btn.textContent = '서명 완료'; }
  };

  async function downloadPdf() {
    var b = $('dlBtn'); b.disabled = true; b.textContent = 'PDF 를 만들고 있어요…';
    try {
      var bytes = null;
      if (C.doc_kind === 'pdf') { var r = await fetch(C.doc_url); if (!r.ok) throw new Error('원본 PDF 를 받지 못했어요'); bytes = await r.arrayBuffer(); }
      var out = await CC.buildPdf(C, { pdfBytes: bytes });
      CC.downloadBytes(out, CC.safeName(C.title) + '_서명완료.pdf');
    } catch (e) { console.warn('[sign] pdf', e); toast('PDF 를 만들지 못했어요. 잠시 뒤 다시 해 주세요.'); }
    finally { b.disabled = false; b.textContent = '완료 계약서 PDF 받기'; }
  }

  load();
})();
