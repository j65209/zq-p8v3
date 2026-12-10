// 정산 계산 단위 시험 — node tools/settle-calc.test.js
const assert = require('assert');
const C = require('../p/settle/calc.js');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('통과', name); };

t('반올림: 0.5원 올림 · 음수 크기 기준', () => {
  assert.strictEqual(C.divRound(5, 10), 1);
  assert.strictEqual(C.divRound(4, 10), 0);
  assert.strictEqual(C.divRound(-5, 10), -1);
  assert.strictEqual(C.rateAmount(12345, 15.5), 1913);   // 1913.475 → 1913
  assert.strictEqual(C.rateAmount(12347, 15.5), 1914);   // 1913.785 → 1914
  assert.strictEqual(C.rateAmount(10001, 12.25), 1225);  // 1225.1225
  assert.strictEqual(C.rateAmount(3, 50), 2);            // 1.5 → 2
  assert.strictEqual(C.rateAmount(0.1 + 0.2, 10), 0);    // 소수 금액은 정수로 자름
});

t('VAT 나누기 · 더하기', () => {
  assert.deepStrictEqual(C.vatSplit(11000), { supply: 10000, vat: 1000 });
  assert.deepStrictEqual(C.vatSplit(10000), { supply: 9091, vat: 909 });
  assert.deepStrictEqual(C.vatAdd(9999), { supply: 9999, vat: 1000, total: 10999 });
});

const items = [
  { option_name: 'A 단품', product_name: '예시 상품', gb_price: 25000, cost_price: 15000, seller_rate: 20, supplier_rate: 30 },
  { option_name: 'B 2개', product_name: '예시 상품', gb_price: 45000, cost_price: 27000, seller_rate: 15, supplier_rate: 25 }
];
const orders = [
  { order_no: '1', market: '자사몰', option_name: 'A 단품', qty: 1, amount: 25000, ordered_at: '2026-12-01' },
  { order_no: '2', market: '자사몰', option_name: 'A  단품', qty: 2, amount: 49999, ordered_at: '2026-12-02' },
  { order_no: '3', market: '자사몰', option_name: 'B 2개', qty: 1, amount: '', ordered_at: '2026-12-02' },
  { order_no: '4', market: '자사몰', option_name: 'B 2개', qty: 1, amount: 45000, ordered_at: '2026-12-03', ship_status: 'canceled' },
  { order_no: '5', market: '자사몰', option_name: 'A 단품', qty: 1, amount: 25000, ordered_at: '2026-12-20' }
];

t('정산 줄: 같은 비율 · 공급사 수수료 % · 결제 수수료 회사 부담', () => {
  const r = C.buildLines(orders, { items, seller_rate_mode: 'same', seller_rate: 10, supplier_mode: 'rate', supplier_rate_mode: 'same', supplier_rate: 30,
    pay_fee_rate: 3.3, pay_fee_bearer: 'company', channel: 'own', from: '2026-12-01', to: '2026-12-10' });
  assert.strictEqual(r.lines.length, 2);
  const a = r.lines[0];
  assert.strictEqual(a.qty, 3); assert.strictEqual(a.sales, 74999);
  assert.strictEqual(a.seller_fee, 7500);   // 7499.9
  assert.strictEqual(a.supplier_fee, 22500); // 22499.7
  assert.strictEqual(a.purchase, 74999 - 22500);
  assert.strictEqual(a.pay_fee, 2475);       // 2474.967
  const b = r.lines[1];
  assert.strictEqual(b.est, true); assert.strictEqual(b.sales, 45000); // 금액 빈 주문 = 수량 × 공구가
  assert.strictEqual(r.totals.sales, 119999);
  assert.strictEqual(r.totals.seller_pay, r.lines[0].seller_pay + r.lines[1].seller_pay);
  assert.strictEqual(r.totals.est, true);
  // 내부 남는 돈 = 매출 − 셀러 − 공급사 − 결제 수수료
  assert.strictEqual(r.totals.company_net, r.totals.sales - r.totals.seller_fee - r.totals.purchase - r.totals.pay_fee);
});

t('정산 줄: 옵션별 비율 · 매입가 · 결제 수수료 셀러 부담 · 셀러몰', () => {
  const r = C.buildLines(orders, { items, seller_rate_mode: 'option', supplier_mode: 'cost', pay_fee_rate: 3, pay_fee_bearer: 'seller', channel: 'seller', from: '2026-12-01', to: '2026-12-31' });
  const a = r.lines.find(l => l.option_name === 'A 단품');
  assert.strictEqual(a.qty, 4); assert.strictEqual(a.sales, 99999);
  assert.strictEqual(a.seller_fee, 20000);   // 19999.8
  assert.strictEqual(a.purchase, 60000);     // 4 × 15000
  assert.strictEqual(a.pay_fee, 3000);       // 2999.97
  assert.strictEqual(a.seller_pay, 17000);
  assert.strictEqual(a.seller_remit, 99999 - 20000); // 셀러 부담이면 셀러는 매출 − 판매 수수료를 보냄
  const f = C.finalFor('seller', 'seller', r.totals);
  assert.strictEqual(f.dir, 'receive'); assert.strictEqual(f.amount, r.totals.seller_remit);
  assert.strictEqual(C.finalFor('supplier', 'seller', r.totals).amount, r.totals.supplier_pay);
});

t('옵션 이름이 공구 조건에 없으면 표시', () => {
  const r = C.buildLines([{ order_no: 'x', option_name: '없는 옵션', qty: 1, amount: 1000 }], { items });
  assert.strictEqual(r.totals.unmatched, 1);
});

t('증정 이벤트: 선착순 · 추가 증정', () => {
  const ev = { type: 'first', winners: 2, min_amount: 30000, target_options: ['A 단품'], per_qty: 1 };
  const w = C.eventWinners(orders, ev);
  assert.deepStrictEqual(w.map(x => x.order_no), ['2']);   // 1 · 5 번은 3만 원 미만, 3 번은 대상 옵션 아님
  const ev2 = { type: 'extra', min_amount: 0, target_options: [], per_qty: 2 };
  const w2 = C.eventWinners(orders, ev2);
  assert.deepStrictEqual(w2.map(x => x.order_no), ['1', '2', '3', '5']);
  assert.strictEqual(w2[0].gift_qty, 2);
});
console.log(`정산 계산 시험 ${n}개 모두 통과`);
