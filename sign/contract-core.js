/* 브라이트비드 전자계약 — 공통 도구 (오피스 전자계약 모듈 · 서명 페이지가 함께 씀)
   - 기본 공구 계약 양식 · {{자리}} 바꾸기
   - pdf.js 로 PDF 그리기, pdf-lib 로 서명을 합친 완료 PDF 만들기 (한글 = Pretendard 글꼴을 필요한 글자만 넣음) */
(function () {
  'use strict';
  var LIB = {
    pdfjs: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
    pdfjsWorker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js',
    pdflib: 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js',
    fontkit: 'https://cdn.jsdelivr.net/npm/@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js',
    font: 'https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/public/static/alternative/Pretendard-Regular.ttf',
    fontBold: 'https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/public/static/alternative/Pretendard-SemiBold.ttf'
  };
  var COMPANY = '브라이트비드';

  var DEFAULT_BODY = [
    '브라이트비드(이하 "갑")와 {{셀러명}}(이하 "을")은 아래 상품의 공동구매 위탁 판매에 관하여 다음과 같이 계약을 맺는다.',
    '',
    '제1조 (목적)',
    '이 계약은 갑이 공급하는 상품을 을이 자신의 채널(인스타그램 · 블로그 · 스토어 등)에서 공동구매 방식으로 판매하고, 그 대가로 갑이 을에게 판매 수수료를 지급하는 데 필요한 사항을 정한다.',
    '',
    '제2조 (당사자)',
    '1. 갑: 브라이트비드',
    '2. 을: {{셀러명}} (연락처: {{셀러 연락처}})',
    '',
    '제3조 (대상 상품)',
    '공동구매 대상 상품은 {{상품명}}(으)로 하며, 판매가 · 옵션 · 구성은 갑이 제공한 상품 정보를 따른다.',
    '',
    '제4조 (판매 기간)',
    '판매 기간은 {{공구 시작일}}부터 {{공구 종료일}}까지로 한다. 기간 연장은 양 당사자가 서면(전자 문서 포함)으로 합의한 경우에 한한다.',
    '',
    '제5조 (역할)',
    '1. 갑은 상품 공급, 주문 처리, 배송, 고객 상담(CS)을 맡는다.',
    '2. 을은 판매 채널 운영과 홍보를 맡으며, 갑이 제공한 상품 정보와 다르게 과장하거나 사실과 다른 내용을 알리지 않는다.',
    '3. 을은 표시광고법 등 관련 법령에 따라 광고 · 협찬 사실을 표기한다.',
    '',
    '제6조 (수수료)',
    '갑은 판매 기간 동안 을의 판매 링크로 발생한 실결제 금액(취소 · 반품 · 환불 금액과 배송비 제외)의 {{수수료율}}%를 을에게 수수료로 지급한다.',
    '',
    '제7조 (정산)',
    '1. 갑은 판매가 끝난 뒤 정산서를 을에게 보내고, {{정산일}}까지 을이 지정한 계좌로 수수료를 지급한다.',
    '2. 관련 법령에 따른 세금(원천징수 등)은 지급 금액에서 공제할 수 있다.',
    '3. 정산서 내용에 이의가 있으면 받은 날부터 7일 안에 알린다.',
    '',
    '제8조 (취소 · 반품 · 교환 책임)',
    '1. 상품 불량 · 오배송 등 상품에 관한 반품 · 교환 책임은 갑이 진다.',
    '2. 을의 사실과 다른 안내 · 과장 광고로 생긴 반품 · 분쟁은 을이 책임진다.',
    '3. 정산 뒤에 반품 · 환불이 생기면 해당 수수료는 다음 정산에서 뺀다.',
    '',
    '제9조 (비밀유지)',
    '양 당사자는 이 계약으로 알게 된 상대방의 영업 정보, 공급가 · 수수료 등 거래 조건, 고객 개인정보를 상대방의 동의 없이 제3자에게 알리거나 이 계약 밖의 목적으로 쓰지 않는다. 이 의무는 계약이 끝난 뒤에도 2년 동안 유지된다.',
    '',
    '제10조 (계약 해지)',
    '한쪽이 이 계약을 위반하고 시정 요구를 받은 날부터 7일 안에 고치지 않으면 상대방은 계약을 해지할 수 있다.',
    '',
    '제11조 (기타)',
    '이 계약에 정하지 않은 사항은 상관례와 관련 법령에 따르며, 분쟁이 생기면 서로 협의하여 해결한다. 이 계약은 전자서명으로 맺으며, 전자서명은 자필 서명과 같은 효력을 가진다.',
    '',
    '계약일: {{계약일}}'
  ].join('\n');

  var DEFAULT_TEMPLATE = { title: '공동구매 위탁 판매 계약서', kind: 'text', body: DEFAULT_BODY, fields: [], is_default: true };

  // ---------- 작은 도구 ----------
  var loaded = {};
  function loadScript(src) {
    if (!loaded[src]) loaded[src] = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src; s.async = true;
      s.onload = function () { res(); }; s.onerror = function () { delete loaded[src]; rej(new Error('불러오기 실패: ' + src)); };
      document.head.appendChild(s);
    });
    return loaded[src];
  }
  async function pdfjs() {
    await loadScript(LIB.pdfjs);
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = LIB.pdfjsWorker;
    return window.pdfjsLib;
  }
  async function pdflib() { await loadScript(LIB.pdflib); await loadScript(LIB.fontkit); return window.PDFLib; }
  var fontCache = {};
  function fontBytes(url) {
    if (!fontCache[url]) fontCache[url] = fetch(url).then(function (r) { if (!r.ok) throw new Error('글꼴을 못 불러왔어요'); return r.arrayBuffer(); })
      .catch(function (e) { delete fontCache[url]; throw e; });
    return fontCache[url];
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { d = d ? new Date(d) : new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function korDate(d) { d = d ? new Date(d) : new Date(); return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일'; }
  function korDateTime(d) { if (!d) return ''; d = new Date(d); return korDate(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }

  // {{자리}} 목록 (나온 차례대로, 겹침 없이)
  function placeholders(body) {
    var out = [], seen = {}, re = /\{\{\s*([^{}]{1,40}?)\s*\}\}/g, m;
    while ((m = re.exec(body || ''))) { if (!seen[m[1]]) { seen[m[1]] = 1; out.push(m[1]); } }
    return out;
  }
  function fill(body, values, keepEmpty) {
    return String(body || '').replace(/\{\{\s*([^{}]{1,40}?)\s*\}\}/g, function (all, k) {
      var v = values && values[k];
      return v != null && String(v).trim() !== '' ? String(v) : (keepEmpty ? all : '            ');
    });
  }

  // 칸 값: 우리 쪽은 보낼 때 채운 값 · 도장, 받는 분은 서명할 때 값
  var TYPE_LABEL = { sign: '서명', name: '이름', date: '날짜', text: '글' };
  function fieldValue(f, c) {
    c = c || {};
    var v = c.values || c.fill_values || {}, sv = c.signer_values || {};
    if (f.who === 'us') {
      if (f.type === 'sign') return c.our_sign || null;
      if (f.type === 'name') return v[f.id] || COMPANY;
      if (f.type === 'date') return v[f.id] || korDate(c.sent_at || Date.now());
      return v[f.id] || '';
    }
    if (f.type === 'sign') return c.sign_image || null;
    if (f.type === 'name') return c.signer_name || '';
    if (f.type === 'date') return c.signed_at ? korDate(c.signed_at) : '';
    return sv[f.id] || '';
  }

  // 글 양식 → HTML (서명 페이지 · 미리보기)
  function textDocHtml(c, opts) {
    opts = opts || {};
    var body = c.body || '';
    var lines = body.split('\n').map(function (ln) {
      var h = esc(ln).replace(/\{\{\s*([^{}]{1,40}?)\s*\}\}/g, '<mark class="cc-ph">$1</mark>');
      if (/^제\s*\d+\s*조/.test(ln)) return '<h4>' + h + '</h4>';
      return ln.trim() ? '<p>' + h + '</p>' : '<div class="cc-gap"></div>';
    }).join('');
    var ours = c.our_sign ? '<img src="' + esc(c.our_sign) + '" alt="브라이트비드 도장">' : '<span class="cc-empty">도장 없음</span>';
    var theirs = c.sign_image ? '<img src="' + esc(c.sign_image) + '" alt="서명">' : '<span class="cc-empty">' + (opts.signHere ? '여기에 서명' : '서명 전') + '</span>';
    return '<article class="cc-doc"><h2 class="cc-title">' + esc(c.title || '') + '</h2>' + lines +
      '<div class="cc-signs">' +
      '<div class="cc-party"><b>갑</b><div>상호: ' + COMPANY + '</div><div class="cc-sig">' + ours + '</div></div>' +
      '<div class="cc-party' + (opts.signHere && !c.sign_image ? ' cc-here' : '') + '" data-sign-here><b>을</b><div>이름: ' + esc(c.signer_name || c.recipient_name || '') + '</div><div class="cc-sig">' + theirs + '</div>' +
      (c.signed_at ? '<div class="cc-when">' + korDateTime(c.signed_at) + ' 서명</div>' : '') + '</div>' +
      '</div></article>';
  }

  // ---------- PDF 그리기 (pdf.js) ----------
  // src = 주소 · ArrayBuffer · Uint8Array. onPage(wrap, pageNo, {width,height}) 로 칸을 얹는다.
  async function renderPdf(src, container, opts) {
    opts = opts || {};
    var lib = await pdfjs();
    var data = typeof src === 'string' ? { url: src } : { data: src instanceof Uint8Array ? src.slice() : new Uint8Array(src).slice() };
    var doc = await lib.getDocument(data).promise;
    container.innerHTML = '';
    var width = opts.width || container.clientWidth || 800;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (var i = 1; i <= doc.numPages; i++) {
      var page = await doc.getPage(i);
      var base = page.getViewport({ scale: 1 });
      var vp = page.getViewport({ scale: width / base.width });
      var wrap = document.createElement('div');
      wrap.className = 'cc-page'; wrap.dataset.page = i;
      wrap.style.width = vp.width + 'px'; wrap.style.height = vp.height + 'px';
      var cv = document.createElement('canvas');
      cv.width = Math.floor(vp.width * dpr); cv.height = Math.floor(vp.height * dpr);
      cv.style.width = vp.width + 'px'; cv.style.height = vp.height + 'px';
      wrap.appendChild(cv);
      var layer = document.createElement('div'); layer.className = 'cc-layer'; wrap.appendChild(layer);
      container.appendChild(wrap);
      await page.render({ canvasContext: cv.getContext('2d'), viewport: page.getViewport({ scale: vp.scale * dpr }) }).promise;
      if (opts.onPage) opts.onPage(layer, i, { width: vp.width, height: vp.height });
    }
    return doc.numPages;
  }
  async function pageCount(bytes) {
    var lib = await pdfjs();
    var doc = await lib.getDocument({ data: new Uint8Array(bytes).slice() }).promise;
    return doc.numPages;
  }

  // ---------- 이미지 ----------
  function loadImg(src) {
    return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { rej(new Error('이미지를 읽지 못했어요')); }; im.src = src; });
  }
  function fileToDataUrl(file) {
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsDataURL(file); });
  }
  // 아무 이미지 → PNG data URL (가장 긴 변 max px, 흰 바탕은 투명으로 바꿀 수 있음)
  async function toPng(src, max, whiteToAlpha) {
    var im = await loadImg(src);
    var s = Math.min(1, (max || 800) / Math.max(im.naturalWidth, im.naturalHeight));
    var w = Math.max(1, Math.round(im.naturalWidth * s)), h = Math.max(1, Math.round(im.naturalHeight * s));
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var g = cv.getContext('2d'); g.drawImage(im, 0, 0, w, h);
    if (whiteToAlpha) {
      var d = g.getImageData(0, 0, w, h), p = d.data;
      for (var i = 0; i < p.length; i += 4) { if (p[i] > 235 && p[i + 1] > 235 && p[i + 2] > 235) p[i + 3] = 0; }
      g.putImageData(d, 0, 0);
    }
    return cv.toDataURL('image/png');
  }
  function dataUrlBytes(du) {
    var b64 = du.split(',')[1] || '', bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  async function embedImage(doc, du) {
    if (/^data:image\/png/.test(du)) return doc.embedPng(dataUrlBytes(du));
    if (/^data:image\/jpe?g/.test(du)) return doc.embedJpg(dataUrlBytes(du));
    return doc.embedPng(dataUrlBytes(await toPng(du, 1200)));
  }
  async function sha256(bytes) {
    if (!(window.crypto && crypto.subtle)) return '';
    var h = await crypto.subtle.digest('SHA-256', bytes);
    return Array.prototype.map.call(new Uint8Array(h), function (x) { return (x < 16 ? '0' : '') + x.toString(16); }).join('');
  }

  // ---------- 완료 PDF 만들기 (pdf-lib) ----------
  // c = 계약 (doc_kind, body, fields, values, our_sign, sign_image, signer_name, signer_values, signed_at, sent_at, viewed_at, signer_ip, id)
  // opts.pdfBytes = 원본 PDF (doc_kind=pdf). 돌려주는 값: Uint8Array
  async function buildPdf(c, opts) {
    opts = opts || {};
    var L = await pdflib();
    var doc = await L.PDFDocument.create();
    doc.registerFontkit(window.fontkit);
    var fb = await Promise.all([fontBytes(LIB.font), fontBytes(LIB.fontBold)]);
    var font = await doc.embedFont(fb[0], { subset: false });
    var bold = await doc.embedFont(fb[1], { subset: false });
    var ink = L.rgb(0.07, 0.09, 0.15), gray = L.rgb(0.42, 0.45, 0.5), line = L.rgb(0.85, 0.86, 0.88);
    var origHash = '';

    function wrapText(text, f, size, maxW) {
      var out = [];
      String(text).split('\n').forEach(function (para) {
        if (!para.trim()) { out.push(''); return; }
        var cur = '';
        var words = para.split(/(\s+)/);
        words.forEach(function (w) {
          var tryS = cur + w;
          if (f.widthOfTextAtSize(tryS, size) <= maxW) { cur = tryS; return; }
          if (cur.trim()) { out.push(cur.replace(/\s+$/, '')); cur = ''; }
          w = w.replace(/^\s+/, '');
          while (f.widthOfTextAtSize(w, size) > maxW) {      // 긴 낱말은 글자 단위로
            var k = 1; while (k < w.length && f.widthOfTextAtSize(w.slice(0, k + 1), size) <= maxW) k++;
            out.push(w.slice(0, k)); w = w.slice(k);
          }
          cur = w;
        });
        if (cur.trim()) out.push(cur.replace(/\s+$/, ''));
      });
      return out;
    }
    function fitText(page, text, x, y, w, h) {   // 칸 안에 맞춰 한 줄로
      text = String(text || ''); if (!text) return;
      var size = Math.min(h * 0.62, 14);
      while (size > 5 && font.widthOfTextAtSize(text, size) > w - 4) size -= 0.5;
      page.drawText(text, { x: x + 2, y: y + (h - size) / 2 + size * 0.18, size: size, font: font, color: ink });
    }
    async function drawImg(page, du, x, y, w, h) {
      if (!du) return;
      var img = await embedImage(doc, du);
      var s = Math.min(w / img.width, h / img.height);
      var dw = img.width * s, dh = img.height * s;
      page.drawImage(img, { x: x + (w - dw) / 2, y: y + (h - dh) / 2, width: dw, height: dh });
    }

    if (c.doc_kind === 'pdf') {
      if (!opts.pdfBytes) throw new Error('원본 PDF 가 없어요');
      origHash = await sha256(opts.pdfBytes);
      var src = await L.PDFDocument.load(opts.pdfBytes, { ignoreEncryption: true });
      var pages = await doc.copyPages(src, src.getPageIndices());
      pages.forEach(function (p) { doc.addPage(p); });
      var fields = c.fields || [];
      for (var i = 0; i < fields.length; i++) {
        var f = fields[i], pg = doc.getPage((f.page || 1) - 1); if (!pg) continue;
        var W = pg.getWidth(), H = pg.getHeight();
        var x = f.x * W, w = f.w * W, h = f.h * H, y = H - f.y * H - h;
        var v = fieldValue(f, c);
        if (f.type === 'sign') await drawImg(pg, v, x, y, w, h); else fitText(pg, v, x, y, w, h);
      }
    } else {
      var body = c.body || '';
      origHash = await sha256(new TextEncoder().encode(body));
      var PW = 595.28, PH = 841.89, M = 56, size = 10.5, lh = 17.5, maxW = PW - M * 2;
      var page = doc.addPage([PW, PH]), y = PH - M;
      var title = c.title || '계약서';
      var tw = bold.widthOfTextAtSize(title, 17);
      page.drawText(title, { x: (PW - tw) / 2, y: y - 17, size: 17, font: bold, color: ink });
      y -= 46;
      var rows = wrapText(body, font, size, maxW);
      for (var r = 0; r < rows.length; r++) {
        if (y < M + lh) { page = doc.addPage([PW, PH]); y = PH - M; }
        var isHead = /^제\s*\d+\s*조/.test(rows[r]);
        if (isHead && r > 0) y -= 4;
        if (rows[r]) page.drawText(rows[r], { x: M, y: y - size, size: size, font: isHead ? bold : font, color: ink });
        y -= rows[r] ? lh : lh * 0.6;
      }
      // 서명 칸 (갑 · 을)
      var boxH = 120;
      if (y - boxH - 24 < M) { page = doc.addPage([PW, PH]); y = PH - M; }
      y -= 20;
      var colW = (maxW - 16) / 2;
      var parties = [
        { k: '갑', who: COMPANY, img: c.our_sign, extra: '' },
        { k: '을', who: c.signer_name || c.recipient_name || '', img: c.sign_image, extra: c.signed_at ? korDateTime(c.signed_at) + ' 서명' : '' }
      ];
      for (var p = 0; p < 2; p++) {
        var bx = M + p * (colW + 16), by = y - boxH;
        page.drawRectangle({ x: bx, y: by, width: colW, height: boxH, borderColor: line, borderWidth: 1 });
        page.drawText(parties[p].k, { x: bx + 12, y: y - 22, size: 12, font: bold, color: ink });
        page.drawText((p === 0 ? '상호: ' : '이름: ') + parties[p].who, { x: bx + 34, y: y - 22, size: 10.5, font: font, color: ink });
        await drawImg(page, parties[p].img, bx + 12, by + 22, colW - 24, boxH - 54);
        if (parties[p].extra) page.drawText(parties[p].extra, { x: bx + 12, y: by + 8, size: 8.5, font: font, color: gray });
      }
    }

    // 마지막 장: 전자서명 확인서 (진행 기록)
    var ap = doc.addPage([595.28, 841.89]), ay = 841.89 - 64;
    ap.drawText('전자서명 확인서', { x: 56, y: ay, size: 18, font: bold, color: ink }); ay -= 34;
    var rowsA = [
      ['계약 제목', c.title || ''],
      ['계약 번호', String(c.id || c.token || '').slice(0, 36)],
      ['보낸 곳', COMPANY],
      ['받는 분', c.recipient_name || ''],
      ['보낸 때', korDateTime(c.sent_at)],
      ['처음 열람', korDateTime(c.viewed_at)],
      ['서명한 때', korDateTime(c.signed_at)],
      ['서명한 분', c.signer_name || ''],
      ['서명 IP (일부)', c.signer_ip || '기록 없음'],
      ['원본 지문 (SHA-256)', origHash || '']
    ];
    rowsA.forEach(function (row) {
      ap.drawLine({ start: { x: 56, y: ay - 8 }, end: { x: 539, y: ay - 8 }, thickness: 0.6, color: line });
      ap.drawText(row[0], { x: 56, y: ay, size: 10, font: font, color: gray });
      var vrows = wrapText(row[1] || '-', font, 10, 330);
      vrows.forEach(function (vr, j) { ap.drawText(vr, { x: 200, y: ay - j * 14, size: 10, font: font, color: ink }); });
      ay -= 18 + (vrows.length - 1) * 14 + 8;
    });
    if (c.sign_image) {
      ap.drawText('받은 서명', { x: 56, y: ay - 4, size: 10, font: font, color: gray });
      await drawImg(ap, c.sign_image, 200, ay - 80, 200, 80);
      ay -= 96;
    }
    ap.drawText('이 문서는 브라이트비드 전자계약으로 맺은 계약입니다. 전자서명은 자필 서명과 같은 효력을 가집니다.', { x: 56, y: 56, size: 8.5, font: font, color: gray });
    doc.setTitle(c.title || '계약서'); doc.setProducer('브라이트비드 전자계약'); doc.setCreator('brightbeed.kr');
    return await doc.save();
  }

  function downloadBytes(bytes, name) {
    var blob = new Blob([bytes], { type: 'application/pdf' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 30000);
  }
  function safeName(s) { return String(s || '계약서').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || '계약서'; }

  // 시연용 도장 (빨간 원 + 브라이트비드)
  function demoStamp() {
    var cv = document.createElement('canvas'); cv.width = 240; cv.height = 240;
    var g = cv.getContext('2d');
    g.strokeStyle = '#d4202b'; g.fillStyle = '#d4202b'; g.lineWidth = 10;
    g.beginPath(); g.arc(120, 120, 104, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(120, 120, 88, 0, Math.PI * 2); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 38px "Pretendard Variable", "Apple SD Gothic Neo", sans-serif'; g.fillText('브라이트', 120, 98);
    g.fillText('비드', 120, 146);
    return cv.toDataURL('image/png');
  }

  window.ContractCore = {
    LIB: LIB, COMPANY: COMPANY, DEFAULT_TEMPLATE: DEFAULT_TEMPLATE, TYPE_LABEL: TYPE_LABEL,
    loadScript: loadScript, pdfjs: pdfjs, pdflib: pdflib,
    placeholders: placeholders, fill: fill, fieldValue: fieldValue, textDocHtml: textDocHtml,
    renderPdf: renderPdf, pageCount: pageCount,
    toPng: toPng, fileToDataUrl: fileToDataUrl, buildPdf: buildPdf, downloadBytes: downloadBytes, safeName: safeName,
    demoStamp: demoStamp, esc: esc, ymd: ymd, korDate: korDate, korDateTime: korDateTime
  };
})();
