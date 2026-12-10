# 브라이트비드 오피스 (/office) 모듈 약속

`office/index.html` · `office/office.js` · `office/office.css` 는 틀(로그인 · 사이드바 · 주소 · 공통 도구)만 맡는다.
다른 기능은 **각자 `office/mod-<이름>.js` (+ `office/mod-<이름>.css`)** 만 만들고 틀 파일은 고치지 않는다.

## 불러오기
- office.js 가 로그인 뒤 `['sellers', 'settle', 'vendor']` 를 돌며 `mod-<이름>.css` · `mod-<이름>.js` 를 불러온다.
  파일이 아직 없으면 조용히 건너뛴다(콘솔 오류 없음 — 먼저 HEAD 로 있는지 본다).
- 새 모듈 이름을 늘리려면 office.js 의 `MODULES` 한 줄만 고친다.
- 전자계약: 꺼 둠 (12-10 사장님 "계약은 굳이 안 넣어도 될 듯"). `mod-contract.*` · `sign/` · `supabase/office-contract.sql` 은 그대로 있고, `MODULES` 목록에 `'contract'` 를 다시 넣으면 켜짐.

## 등록
```js
OFFICE.register({
  id: 'sellers',                 // 고유 이름
  group: 'seller',               // 사이드바 묶음: catalog | seller | gonggu | contract
  title: '셀러',                  // 메뉴 글자
  icon: 'users',                 // OFFICE.icon 이름 (아래) 또는 '<svg …>' 원문
  order: 10,                     // 같은 묶음 안 순서 (작을수록 위)
  routes: ['sellers'],           // #/sellers 로 열림. 첫 번째가 메뉴 주소
  badge: function () { return 0; }, // (선택) 메뉴 옆 빨간 숫자
  render: function (el, params) { /* el = 본문 칸. params = { path: ['sellers', '123'], query: {tab:'x'} } */ }
});
```
- 한 모듈이 메뉴 여러 개를 원하면 `register` 를 여러 번 부른다 (예: 셀러 · 인플루언서 찾기 · 협업 제안 · 샘플).
- `#/sellers/<id>` 처럼 뒤에 붙은 경로도 `routes` 첫 조각이 같으면 그 모듈로 온다 (`params.path`).
- 사이드바 묶음 순서: **카탈로그**(카탈로그 · 링크 관리 · 상품 관리) / **셀러**(셀러 · 인플루언서 찾기 · 협업 제안 · 샘플) / **공동구매**(공동구매 현황 · 정산서) / **계약**(전자계약).
- 위 검색줄은 `OFFICE.onSearch(fn)` 로 받는다 (화면을 바꾸면 저절로 풀림).

## 공통 도구 `window.OFFICE`
| 이름 | 쓰임 |
|---|---|
| `sb` | Supabase 클라이언트 (관리자 로그인 상태) |
| `toast(msg, bad?)` | 아래 알림. `bad=true` 면 빨간색 |
| `confirm(title, body, okLabel?)` | Promise<boolean> 확인 창 |
| `modal({ title, body(html 또는 노드), wide?, actions:[{label, primary?, onClick(close)}] })` | 창 띄우기. `close()` 돌려줌 |
| `fmt.won(n)` · `fmt.ago(iso)` · `fmt.date(iso)` · `fmt.pct(n)` | 숫자 · 시각 글자 |
| `esc(s)` | HTML 글자 막기 |
| `icon(name)` | 아이콘 svg 글자 |
| `csv(rows, filename)` | rows = [[머리…], [값…]] → BOM 붙은 CSV 받기 (엑셀 한글 안 깨짐) |
| `go(route)` | `OFFICE.go('sellers/12')` → `#/sellers/12` |
| `isMissingTable(error)` | 표 없음(42P01 · PGRST205) 이면 true → 예시 데이터로 보여 주기 |
| `banner(msg)` | 화면 위 노란 띠 (표 준비 중 등) |

## 디자인
- `office/office.css` 맨 위 `:root` 변수를 그대로 쓴다: `--bg --card --ink --ink-2 --ink-3 --line --pri --pri-soft --ok --warn --bad --hot --r --r-sm --sh` 등.
- 그대로 쓰면 되는 class: `.head`(제목줄) `.card` `.btn .btn.pri .btn.sm` `.chips .chip.on` `.badge(.ok .warn .bad .hot .pri)` `.input` `.field` `.row2 .row3`
  `.kpis .kpi(.l .v .s)` `.tabs .tab.on` `table.tbl.stackable`(휴대폰에서 줄마다 세로 — td 에 `data-l="칸 이름"`) `.empty` `.notice` `.toolbar` `.switch[aria-checked]`.
- 모듈 css 의 class 는 `m-<이름>-` 으로 시작해 다른 모듈과 안 겹치게.
- 화면 글은 한글. 시험은 headless 로만.

## 벤더팀 (12-10)
- 사장님 "이제부터 벤더팀 전산은 /오피스를 쓸게 · 기존 기능들 또한 추가". 사이드바 묶음 `vendor`(벤더팀).
- `mod-vendor.js` 는 메뉴만. 화면 · 코드는 오피스 앱 벤더팀을 그대로 옮긴 것을 맥미니(`ws.beaduniverse.kr/office-mods/vendor.js`)에서 받는다 — 비공개 저장소 쪽 `tools/build-gongu-vendor.py` 로 만듦.
- 자료는 맥미니 프록시(PIN = 로그인 PIN, `localStorage.bb_office_pin`) · 오피스 저장소. "나는 ○○○" 은 `bb_office_me`, 대표 이름은 관리자 PIN 으로만.
