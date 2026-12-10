/* 받는 분 정산서 (로그인 없음) — ?t=<토큰> 으로 gb_settle_open 함수만 부른다. ?t=demo 는 시연 모드(예시 숫자). */
(function () {
  'use strict';
  var SB_URL = 'https://cekwwzyhmlolovyxfmpf.supabase.co';
  var SB_KEY = 'sb_publishable_gzCoMQccPNdu8Mr9_2sanw_s8W7gNgN';
  var XLSX_URL = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
  var app = document.getElementById('app');
  var dlBtn = document.getElementById('dlBtn');
  var C = window.GBCalc;

  var CH = { own: '자사몰', seller: '셀러몰' };
  var PARTY = { seller: '셀러', supplier: '공급사' };
  var BEARER = { company: '브라이트비드', seller: '셀러', supplier: '공급사' };
  var TAX = { none: '발행 안 함', todo: '발행 예정', issued: '발행 완료' };
  var ST = { confirmed: '확정', sent: '확정', paid: '지급 완료' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function won(n) { return Math.trunc(Number(n) || 0).toLocaleString('ko-KR') + '원'; }
  function num(n) { return Math.trunc(Number(n) || 0).toLocaleString('ko-KR'); }
  function d(s) { return s ? String(s).slice(0, 10).replace(/-/g, '.') : '-'; }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function ymd(x) { return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); }
  function addDays(s, n) { var x = new Date(s + 'T00:00:00'); x.setDate(x.getDate() + n); return ymd(x); }

  function invalid() {
    document.title = '정산서 · 링크 확인';
    app.innerHTML = '<div class="state"><div class="state-ic">!</div><h1>링크가 만료되었거나 유효하지 않아요</h1><p>링크가 만료되었거나 유효하지 않아요. 공급사에 새 링크를 요청해 주세요.</p></div>';
  }
  function failed() {
    app.innerHTML = '<div class="state"><div class="state-ic">!</div><h1>정산서를 불러오지 못했어요</h1><p>인터넷 연결을 확인하고 잠시 뒤 다시 열어 주세요.</p><button class="btn pri" onclick="location.reload()">다시 열기</button></div>';
  }

  // 시연 모드: 실제 데이터가 아님을 화면 · 엑셀에 분명히 표시
  function demo() {
    var t = ymd(new Date()), from = addDays(t, -20), to = addDays(t, -14);
    var items = [
      { option_name: '머플러 그레이', gb_price: 39000 }, { option_name: '머플러 베이지', gb_price: 39000 }, { option_name: '머플러 2개 세트', gb_price: 72000 }
    ];
    var orders = [], seed = 3;
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    for (var i = 0; i < 140; i++) {
      var it = items[Math.floor(rnd() * items.length)], q = rnd() < 0.85 ? 1 : 2;
      orders.push({ order_no: 'EX' + i, market: rnd() < 0.7 ? '자사몰' : '네이버', option_name: it.option_name, qty: q, amount: it.gb_price * q, ordered_at: addDays(from, Math.floor(rnd() * 7)) });
    }
    var cfg = { channel: 'own', items: items, seller_rate_mode: 'same', seller_rate: 20, supplier_mode: 'rate', supplier_rate: 30, pay_fee_rate: 3.3, pay_fee_bearer: 'company', from: from, to: to };
    var r = C.buildLines(orders, cfg), f = C.finalFor('seller', 'own', r.totals);
    return {
      demo: true, title: '예시 · 겨울 머플러 공구 정산서', party: 'seller', recipient_name: '예시 셀러', period_from: from, period_to: to, base_date: addDays(t, -10), pay_due_date: addDays(t, -3),
      status: 'sent', vat_included: true, tax_invoice: 'todo', final_dir: f.dir, final_amount: f.amount, issued_at: addDays(t, -10),
      campaign: { name: '예시 · 겨울 머플러 공구', seller_name: '예시 셀러', supplier_name: '예시 공급사', channel: 'own', start_date: from, end_date: to },
      config: { channel: 'own', seller_rate: 20, pay_fee_rate: 3.3, pay_fee_bearer: 'company' }, lines: r.lines, totals: r.totals
    };
  }

  function render(s) {
    var sup = s.party === 'supplier', cf = s.config || {}, c = s.campaign || {}, t = s.totals || {};
    var chan = cf.channel || c.channel || 'own';
    var v = C.withVat(s.final_amount || 0, s.vat_included);
    var dirTxt = s.final_dir === 'receive' ? (s.recipient_name || '셀러') + ' → 브라이트비드 입금' : '브라이트비드 → ' + (s.recipient_name || PARTY[s.party]) + ' 지급';
    function fin(l) { return sup ? l.supplier_pay : (chan === 'seller' ? l.seller_remit : l.seller_pay); }
    document.title = (s.title || '정산서') + ' · 브라이트비드';
    var rateTxt = sup ? (cf.supplier_mode === 'cost' ? '매입가 기준' : (cf.supplier_rate != null ? '공급사 수수료 ' + cf.supplier_rate + '%' : '옵션별')) : (cf.seller_rate != null && cf.seller_rate_mode !== 'option' ? '판매 수수료 ' + cf.seller_rate + '%' : '옵션별 수수료');
    var info = [
      ['받는 분', (s.recipient_name || '-') + ' (' + (PARTY[s.party] || '') + ')'], ['공동구매', c.name || '-'], ['셀러', c.seller_name || '-'], ['판매 채널', CH[chan] || '-'],
      ['정산 기간', d(s.period_from) + ' ~ ' + d(s.period_to)], ['정산 기준일', d(s.base_date)], ['지급 예정일', d(s.pay_due_date)],
      ['수수료', rateTxt], ['결제 수수료', (cf.pay_fee_rate != null ? cf.pay_fee_rate + '% · ' : '') + (BEARER[cf.pay_fee_bearer] || '-') + ' 부담'],
      ['세금계산서', TAX[s.tax_invoice || 'none']], ['발행일', d(s.issued_at)]
    ];
    var html = '';
    if (s.demo) html += '<div class="demo">시연 모드 — 예시 숫자로 채운 정산서예요. 실제 금액이 아니에요.</div>';
    html += '<section class="hero"><div><span class="chip ' + (s.status === 'paid' ? 'ok' : '') + '">' + esc(ST[s.status] || '확정') + '</span>' +
      '<h1>' + esc(s.title || '정산서') + '</h1><p>' + esc(d(s.period_from) + ' ~ ' + d(s.period_to)) + ' · ' + esc(s.recipient_name || '') + ' 님</p></div>' +
      '<div class="final"><small>' + esc(dirTxt) + '</small><b>' + won(v.total) + '</b><span>' + (s.vat_included ? 'VAT 포함 · 공급가액 ' + won(v.supply) + ' + 부가세 ' + won(v.vat) : 'VAT 별도 · 정산 ' + won(v.supply) + ' + 부가세 ' + won(v.vat)) + '</span></div></section>';
    html += '<section class="card"><h2>기본 정보</h2><dl class="kv">' + info.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl></section>';
    var sums = [['판매수량', num(t.qty) + '개'], ['매출', won(t.sales)]];
    if (sup) { sums.push(['공급사 수수료', won(t.supplier_fee)]); sums.push(['공급가', won(t.purchase)]); }
    else sums.push(['판매 수수료', won(t.seller_fee)]);
    sums.push(['결제 수수료', won(t.pay_fee)]);
    html += '<section class="sums">' + sums.map(function (x) { return '<div><small>' + esc(x[0]) + '</small><b>' + esc(x[1]) + '</b></div>'; }).join('') + '</section>';
    var cols = ['마켓', '옵션', '판매수량', '매출'].concat(sup ? ['공급사 수수료', '공급가'] : ['판매 수수료']).concat(['결제 수수료', '최종 정산 금액']);
    html += '<section class="card"><h2>정산 내역 <small>마켓별 · 옵션별</small></h2><div class="tbl-wrap"><table class="tbl"><thead><tr>' + cols.map(function (x, i) { return '<th' + (i > 1 ? ' class="r"' : '') + '>' + x + '</th>'; }).join('') + '</tr></thead><tbody>' +
      (s.lines || []).map(function (l) {
        var cells = [[l.market, ''], [l.option_name || '-', ''], [num(l.qty), 'r'], [won(l.sales) + (l.est ? ' <em class="est">공구가로 계산</em>' : ''), 'r', 1]]
          .concat(sup ? [[won(l.supplier_fee), 'r'], [won(l.purchase), 'r']] : [[won(l.seller_fee) + (l.seller_rate != null ? ' <em>' + l.seller_rate + '%</em>' : ''), 'r', 1]])
          .concat([[won(l.pay_fee), 'r'], [won(fin(l)), 'r b']]);
        return '<tr>' + cells.map(function (x, i) { return '<td data-l="' + cols[i] + '" class="' + x[1] + '"><span>' + (x[2] ? x[0] : esc(x[0])) + '</span></td>'; }).join('') + '</tr>';
      }).join('') + '</tbody><tfoot><tr>' +
      ['합계', '', num(t.qty), won(t.sales)].concat(sup ? [won(t.supplier_fee), won(t.purchase)] : [won(t.seller_fee)]).concat([won(t.pay_fee), won(sup ? t.supplier_pay : (chan === 'seller' ? t.seller_remit : t.seller_pay))])
        .map(function (x, i) { return '<td data-l="' + (i ? cols[i] : '') + '" class="' + (i > 1 ? 'r' : '') + (i === 1 ? ' empty-l' : '') + '">' + esc(x) + '</td>'; }).join('') + '</tr></tfoot></table></div></section>';
    html += '<section class="rules"><h3>계산 방법</h3><ul>' + C.RULES.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>' +
      (s.expires_at ? '<p>이 링크는 ' + d(s.expires_at) + '까지 열려요.</p>' : '') + '</section>';
    app.innerHTML = html;
    dlBtn.hidden = false;
    dlBtn.onclick = function () { excel(s, cols, fin, info, v, chan); };
  }

  function loadXlsx() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    return new Promise(function (ok, no) { var sc = document.createElement('script'); sc.src = XLSX_URL; sc.onload = function () { ok(window.XLSX); }; sc.onerror = no; document.head.appendChild(sc); });
  }
  function excel(s, cols, fin, info, v, chan) {
    var sup = s.party === 'supplier', t = s.totals || {};
    var rows = [];
    if (s.demo) rows.push(['※ 시연 모드', '예시 숫자예요. 실제 금액이 아니에요.']);
    rows.push(['정산서', s.title || '']);
    info.forEach(function (r) { rows.push(r); });
    rows.push([s.final_dir === 'receive' ? '최종 정산 금액 (입금)' : '최종 정산 금액 (지급)', v.total], ['공급가액', v.supply], ['부가세', v.vat], [], ['정산 내역'], cols);
    (s.lines || []).forEach(function (l) { rows.push([l.market, l.option_name, l.qty, l.sales].concat(sup ? [l.supplier_fee, l.purchase] : [l.seller_fee]).concat([l.pay_fee, fin(l)])); });
    rows.push(['합계', '', t.qty, t.sales].concat(sup ? [t.supplier_fee, t.purchase] : [t.seller_fee]).concat([t.pay_fee, sup ? t.supplier_pay : (chan === 'seller' ? t.seller_remit : t.seller_pay)]));
    var name = String(s.title || '정산서').replace(/[\\/:*?"<>|]+/g, '_') + '.xlsx';
    loadXlsx().then(function (X) {
      var ws = X.utils.aoa_to_sheet(rows);
      ws['!cols'] = [{ wch: 22 }, { wch: 28 }, { wch: 10 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 16 }];
      var wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, '정산서'); X.writeFile(wb, name);
    }, function () {
      var csv = '﻿' + rows.map(function (r) { return r.map(function (x) { x = x == null ? '' : String(x); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(','); }).join('\r\n');
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = name.replace(/\.xlsx$/, '.csv'); a.click();
    });
  }

  var tk = new URLSearchParams(location.search).get('t') || '';
  if (tk === 'demo') { render(demo()); return; }
  if (!/^[0-9a-f]{16,128}$/i.test(tk)) { invalid(); return; }
  if (!window.supabase) { failed(); return; }
  var sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  sb.rpc('gb_settle_open', { p_token: tk }).then(function (r) {
    if (r.error) { if (/PGRST202|42883|not find/i.test((r.error.code || '') + ' ' + (r.error.message || ''))) invalid(); else failed(); return; }
    if (!r.data || r.data.error) { invalid(); return; }
    render(r.data);
  }, failed);
})();
