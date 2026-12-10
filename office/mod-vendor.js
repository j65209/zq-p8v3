/* 벤더팀 (12-10 사장님 "이제부터 벤더팀 전산은 /오피스를 쓸게 · 기존 기능들 또한 추가")
   오피스 앱 벤더팀 화면을 그대로 옮긴 코드는 맥미니(비공개 저장소)에서 받아 온다 — 이 공개 파일엔 메뉴만.
   자료: 맥미니 프록시(블로그페이 매출 · 공구 일정 · 공구진행 마진 · 벤더 분석) + 오피스 저장소(출금 요청 · 원천세 · 업체 정보). */
(function () {
  'use strict';
  var SRC = 'https://ws.beaduniverse.kr/office-mods/vendor';
  var loading = null;
  function load() {
    if (window.BBVendor) return Promise.resolve();
    if (loading) return loading;
    loading = new Promise(function (ok, no) {
      var v = Math.floor(Date.now() / 60000);
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = SRC + '.css?v=' + v; document.head.appendChild(l);
      var s = document.createElement('script'); s.src = SRC + '.js?v=' + v;
      s.onload = function () { window.BBVendor ? ok() : no(new Error('준비 안 됨')); };
      s.onerror = function () { loading = null; no(new Error('불러오기 실패')); };
      document.body.appendChild(s);
    });
    return loading;
  }
  function page(key) {
    return function (el) {
      el.innerHTML = '<div class="card empty"><b>벤더팀 화면을 불러오는 중…</b>맥미니에서 받아 와요</div>';
      load().then(function () { if (location.hash.indexOf('#/' + ROUTES[key]) === 0) BBVendor.mount(el, key); })
        .catch(function () { el.innerHTML = '<div class="card empty"><b>맥미니에 닿지 않아요</b>잠시 뒤 새로고침해 주세요</div>'; });
    };
  }
  var I = {
    sales: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>',
    margin: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16"/></svg>',
    analysis: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3M8 11h6M11 8v6"/></svg>',
    withdraw: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="6" width="20" height="13" rx="2"/><path d="M2 10h20M6 15h4"/></svg>',
    wht: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>'
  };
  var ROUTES = { sales: 'vendor', margin: 'vendor-margin', analysis: 'vendor-analysis', withdraw: 'vendor-withdraw', wht: 'vendor-wht' };
  var TITLES = { sales: '공구 일정', margin: '공구 진행 · 셀러 순위', analysis: '벤더 분석', withdraw: '출금 요청', wht: '원천세 · 업체 정보' };
  // 공동구매 › 통계 맨 위 '우리 매출' (블로그페이 오늘 · 어제 · 이번 달 + 오늘 판매 TOP) — 12-10 사장님 "통계에 우리 매출 넣고"
  OFFICE.statsTop = function (slot, bottom) {
    load().then(function () { if (window.BBVendor && BBVendor.mountSales && document.body.contains(slot)) BBVendor.mountSales(slot, bottom); })
      .catch(function () { slot.innerHTML = ''; });
  };
  var early = document.querySelector('.m-gb-our:not(.m-gb-hist)');   // 통계를 먼저 그린 뒤 이 모듈이 늦게 붙은 경우
  if (early && !early.firstChild) OFFICE.statsTop(early, document.querySelector('.m-gb-hist'));
  // '공구 진행 · 셀러 순위' 는 통계로 합침 (12-10) — 옛 주소로 오면 통계로
  function oldMargin() { if (location.hash.indexOf('#/vendor-margin') === 0) location.replace('#/stats'); }
  oldMargin(); window.addEventListener('hashchange', oldMargin);
  ['sales', 'analysis', 'withdraw', 'wht'].forEach(function (k, i) {
    OFFICE.register({ id: 'vendor-' + k, group: 'vendor', order: i + 1, title: TITLES[k], icon: I[k], routes: [ROUTES[k]], render: page(k) });
  });
})();
