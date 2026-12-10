/* global module */
/* 공동구매 정산 계산 (오피스 mod-settle.js · 공개 정산서 p/settle/ 가 같이 씀)
 *
 * ── 반올림 규칙 (화면 도움말과 같은 말) ──────────────────────────────
 *  1) 돈은 모두 원 단위 정수. 소수 원은 남기지 않는다.
 *  2) 수수료(판매 · 공급사 · 결제)는 "마켓 × 옵션 한 줄"마다 따로 계산해
 *     원 단위 반올림(0.5원 이상 올림, 음수는 크기 기준)한 뒤, 합계는 줄을 더한다.
 *     → 줄 합계와 맨 아래 합계가 1원도 어긋나지 않는다.
 *  3) 수수료율은 소수 둘째 자리(예: 12.25%)까지. 계산은 정수로만 한다(부동소수 오차 없음).
 *  4) 매출 = 올린 주문의 금액 합. 금액 칸이 빈 주문만 수량 × 공구가로 채우고 '공구가로 계산' 표시.
 *     취소 주문은 빼고 센다.
 *  5) VAT 포함이면 최종 금액을 공급가액 = 반올림(금액 × 10 ÷ 11), 부가세 = 금액 − 공급가액 으로 나눠 보여 준다.
 *     VAT 별도면 부가세 = 반올림(금액 × 10%) 를 더해 지급 합계를 만든다.
 * ────────────────────────────────────────────────────────────────── */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GBCalc = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function int(n) { n = Number(n); return isFinite(n) ? Math.trunc(n) : 0; }

  // a ÷ b 를 정수로 반올림 (a, b 정수, b > 0). 0.5 는 크기 기준으로 올림.
  function divRound(a, b) {
    var neg = a < 0, x = Math.abs(a);
    var q = Math.floor(x / b), r = x - q * b;
    if (r * 2 >= b) q += 1;
    return neg ? -q : q;
  }
  function roundWon(x) { x = Number(x) || 0; return x < 0 ? -Math.round(-x) : Math.round(x); }

  // 수수료율(%) → 만분율 정수 (12.25% → 1225)
  function rateBp(rate) { var r = Number(rate); return isFinite(r) ? Math.round(r * 100) : 0; }
  // 금액 × 율% → 원 (줄마다 반올림)
  function rateAmount(amount, rate) { return divRound(int(amount) * rateBp(rate), 10000); }

  function vatSplit(total) {             // VAT 포함 금액 → { supply, vat }
    total = int(total);
    var supply = divRound(total * 10, 11);
    return { supply: supply, vat: total - supply };
  }
  function vatAdd(amount) {              // VAT 별도 금액 → { supply, vat, total }
    amount = int(amount);
    var vat = rateAmount(amount, 10);
    return { supply: amount, vat: vat, total: amount + vat };
  }

  function inRange(d, from, to) {
    if (!d) return true;
    d = String(d).slice(0, 10);
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  }
  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }

  /* 정산 줄 만들기
   * orders: [{ order_no, market, option_name, qty, amount, ordered_at, ship_status }]
   * cfg: {
   *   items: [{ option_name, product_name, gb_price, cost_price, seller_rate, supplier_rate }],
   *   seller_rate_mode: 'same'|'option', seller_rate,
   *   supplier_mode: 'rate'|'cost' (공급사 수수료 % / 매입가), supplier_rate_mode: 'same'|'option', supplier_rate,
   *   pay_fee_rate, pay_fee_bearer: 'company'|'seller'|'supplier',
   *   channel: 'own'(자사몰 — 돈이 우리에게) | 'seller'(셀러몰 — 돈이 셀러에게), from, to }
   */
  function buildLines(orders, cfg) {
    cfg = cfg || {};
    var items = cfg.items || [];
    var byOpt = {};
    items.forEach(function (it) { byOpt[norm(it.option_name)] = it; });
    var groups = {}, order = [];
    (orders || []).forEach(function (o) {
      if (o.ship_status === 'canceled') return;
      if (!inRange(o.ordered_at, cfg.from, cfg.to)) return;
      var opt = norm(o.option_name), mk = norm(o.market) || '기본';
      var key = mk + '\u0001' + opt;
      var g = groups[key];
      if (!g) {
        var it = byOpt[opt] || null;
        g = groups[key] = { market: mk, option_name: opt, product_name: it ? norm(it.product_name) : '', item: it,
          qty: 0, sales: 0, est: false, unmatched: !it, orders: 0 };
        order.push(key);
      }
      var q = int(o.qty) || 0;
      g.qty += q; g.orders += 1;
      if (o.amount === null || o.amount === undefined || o.amount === '') {
        g.sales += q * int(g.item ? g.item.gb_price : 0); g.est = true;
      } else g.sales += int(o.amount);
    });
    var bearer = cfg.pay_fee_bearer || 'company';
    var lines = order.map(function (k) {
      var g = groups[k], it = g.item || {};
      var sRate = cfg.seller_rate_mode === 'option' ? it.seller_rate : cfg.seller_rate;
      var pRate = cfg.supplier_rate_mode === 'option' ? it.supplier_rate : cfg.supplier_rate;
      var sellerFee = rateAmount(g.sales, sRate);
      var payFee = rateAmount(g.sales, cfg.pay_fee_rate);
      var purchase, supplierFee;
      if (cfg.supplier_mode === 'cost') { purchase = g.qty * int(it.cost_price); supplierFee = g.sales - purchase; }
      else { supplierFee = rateAmount(g.sales, pRate); purchase = g.sales - supplierFee; }
      var sellerPay = sellerFee - (bearer === 'seller' ? payFee : 0);
      var supplierPay = purchase - (bearer === 'supplier' ? payFee : 0);
      var sellerRemit = (g.sales - payFee) - sellerPay;           // 셀러몰: 셀러가 우리에게 보낼 돈
      var companyNet = g.sales - sellerFee - purchase - (bearer === 'company' ? payFee : 0);   // 내부용, 공개 안 함
      return {
        market: g.market, option_name: g.option_name, product_name: g.product_name,
        orders: g.orders, qty: g.qty, sales: g.sales, est: g.est, unmatched: g.unmatched,
        gb_price: int(it.gb_price), seller_rate: Number(sRate) || 0, supplier_rate: cfg.supplier_mode === 'cost' ? null : (Number(pRate) || 0),
        cost_price: cfg.supplier_mode === 'cost' ? int(it.cost_price) : null,
        seller_fee: sellerFee, supplier_fee: supplierFee, purchase: purchase, pay_fee: payFee,
        seller_pay: sellerPay, supplier_pay: supplierPay, seller_remit: sellerRemit, company_net: companyNet
      };
    });
    return { lines: lines, totals: sumLines(lines) };
  }

  var SUM_KEYS = ['orders', 'qty', 'sales', 'seller_fee', 'supplier_fee', 'purchase', 'pay_fee', 'seller_pay', 'supplier_pay', 'seller_remit', 'company_net'];
  function sumLines(lines) {
    var t = {};
    SUM_KEYS.forEach(function (k) { t[k] = 0; });
    (lines || []).forEach(function (l) { SUM_KEYS.forEach(function (k) { t[k] += int(l[k]); }); });
    t.est = (lines || []).some(function (l) { return l.est; });
    t.unmatched = (lines || []).filter(function (l) { return l.unmatched; }).length;
    return t;
  }

  /* 받는 분 기준 최종 정산 금액
   * party 'seller': 자사몰 → 우리가 셀러에게 지급(seller_pay) / 셀러몰 → 셀러가 우리에게 입금(seller_remit)
   * party 'supplier': 우리가 공급사에게 지급(supplier_pay) */
  function finalFor(party, channel, totals) {
    totals = totals || {};
    if (party === 'supplier') return { dir: 'pay', amount: int(totals.supplier_pay) };
    if (channel === 'seller') return { dir: 'receive', amount: int(totals.seller_remit) };
    return { dir: 'pay', amount: int(totals.seller_pay) };
  }
  function withVat(amount, vatIncluded) {
    if (vatIncluded) { var s = vatSplit(amount); return { supply: s.supply, vat: s.vat, total: int(amount) }; }
    return vatAdd(amount);
  }

  /* 증정 이벤트
   * ev: { type:'first'(선착순)|'extra'(추가 증정), winners, min_amount, target_options:[], per_qty }
   * 주문 줄들을 주문번호로 묶어(같은 주문의 여러 옵션) 조건을 본다. 취소 주문 제외.
   * 선착순: 주문일 → 주문번호 순으로 앞에서 winners 명. 추가 증정: 조건 맞는 주문 모두. */
  function eventWinners(orders, ev) {
    ev = ev || {};
    var targets = (ev.target_options || []).map(norm).filter(Boolean);
    var byNo = {}, list = [];
    (orders || []).forEach(function (o) {
      if (o.ship_status === 'canceled') return;
      var no = norm(o.order_no) || ('#' + list.length);
      var g = byNo[no];
      if (!g) { g = byNo[no] = { order_no: no, ordered_at: o.ordered_at || '', amount: 0, target_qty: 0, buyer: o.buyer || '' }; list.push(g); }
      if (o.ordered_at && (!g.ordered_at || o.ordered_at < g.ordered_at)) g.ordered_at = o.ordered_at;
      g.amount += int(o.amount);
      if (!targets.length || targets.indexOf(norm(o.option_name)) >= 0) g.target_qty += int(o.qty);
    });
    var min = int(ev.min_amount);
    var ok = list.filter(function (g) { return g.target_qty > 0 && g.amount >= min; });
    ok.sort(function (a, b) {
      if (a.ordered_at !== b.ordered_at) return a.ordered_at < b.ordered_at ? -1 : 1;
      return a.order_no < b.order_no ? -1 : a.order_no > b.order_no ? 1 : 0;
    });
    var per = Math.max(1, int(ev.per_qty) || 1);
    if (ev.type === 'first') ok = ok.slice(0, Math.max(0, int(ev.winners)));
    return ok.map(function (g) { return { order_no: g.order_no, ordered_at: g.ordered_at, amount: g.amount, buyer: g.buyer, gift_qty: per }; });
  }

  return {
    int: int, divRound: divRound, roundWon: roundWon, rateBp: rateBp, rateAmount: rateAmount,
    vatSplit: vatSplit, vatAdd: vatAdd, withVat: withVat, buildLines: buildLines, sumLines: sumLines,
    finalFor: finalFor, eventWinners: eventWinners,
    RULES: [
      '돈은 원 단위 정수예요. 수수료는 마켓 × 옵션 줄마다 계산해 원 단위 반올림(0.5원 이상 올림)하고, 합계는 줄을 더해요.',
      '수수료율은 소수 둘째 자리(예: 12.25%)까지 쓸 수 있어요.',
      '매출은 올린 주문 금액의 합이에요. 금액이 빈 주문만 수량 × 공구가로 채우고 \'공구가로 계산\' 표시가 붙어요. 취소 주문은 빼요.',
      'VAT 포함이면 공급가액 = 반올림(금액 × 10 ÷ 11), 부가세 = 금액 − 공급가액. VAT 별도면 부가세 10%를 더해요.'
    ]
  };
});
