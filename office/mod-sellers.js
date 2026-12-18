/* 브라이트비드 오피스 · 셀러 모듈 — 셀러 · 인플루언서 리스트(분야 꼬리표 · 그룹) · 협업 제안(인스타 DM)
   데이터: supabase/office-sellers.sql (cat_sellers_master · cat_sm_groups · cat_sm_offers · cat_sm_dm · cat_sm_settings)
   명단 채우기: 맥미니 sixshop-collector src/gonggu-sellers.ts (30분) · DM 보내기: src/gonggu-dm.ts (10분, 사람이 [보내기] 확정한 것만)
   표가 아직 없으면 노란 띠 + 예시 데이터로 보여 준다(저장 안 됨). */
(function () {
  'use strict';
  var O = window.OFFICE;
  if (!O) return;
  var esc = O.esc, icon = O.icon, fmt = O.fmt;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };

  var CATS = ['식품', '리빙', '건강', '육아', '교육', '여행', '캠핑', '가전', '패션', '뷰티', '반려동물', '기타'];
  var PLATS = [['instagram', '인스타그램'], ['youtube', '유튜브'], ['tiktok', '틱톡'], ['blog', '블로그']];
  var BANDS = [['', '전체'], ['0-10000', '1만 미만'], ['10000-50000', '1만~5만'], ['50000-100000', '5만~10만'], ['100000-500000', '10만~50만'], ['500000-', '50만 이상']];
  var STATUS = ['대기', '거래중', '보류', '거래종료'];
  var ST_CLS = { 대기: '', 거래중: 'ok', 보류: 'warn', 거래종료: 'bad' };
  var DM_CLS = { 대기: '', '보내는 중': 'pri', 보냄: 'ok', 실패: 'bad', 답장: 'hot', 취소: '' };
  var SOURCES = ['시트 셀러', '인플루언서 리스트', '공구 수집', '시딩', '셀러 신청', '공구 신청', '링크', '직접 등록'];
  // 12-10 사장님 "리빙, 육아, 음식, 건기식 이런식으로 특징" — 맥미니 오푸스(gonggu-analyze)가 붙이는 분야 꼬리표
  var FIELDS = ['리빙', '인테리어', '육아', '음식', '건기식', '다이어트·운동', '뷰티', '패션', '주얼리·잡화', '반려동물', '여행', '캠핑', '교육', '가전·테크', '공구', '일상'];
  var SITE = 'https://brightbeed.kr';
  var PAGE = 50;
  // 12-10 인스타 첫 화면 미리보기 칸 (맥미니 gonggu-igfill 이 채움)
  var IG_COLS = ',ig_pic,ig_full_name,ig_following,ig_posts,ig_private,ig_verified,ig_ext,ig_grid,ig_at,ig_miss';
  var COLS = 'id,key,ig,name,contact_name,phone,email,platform,youtube,youtube_subs,followers,er,gender,bio,category,category_auto,cat,tier,status,manager,memo,tags,sources,deals,last_deal,last_contact_at,link_id,created_at,updated_at,deleted_at,src_meta,fields,traits,analyzed_at' + IG_COLS;

  /* ---------- 표 준비 · 예시 데이터 ---------- */
  var S = { missing: null, settings: null, groups: [], counts: {} };
  function demo() { return S.missing === true; }
  var DEMO = (function () {
    var names = ['예시 셀러 하나', '예시 셀러 둘', '예시 셀러 셋', '예시 인플루언서 A', '예시 인플루언서 B', '예시 인플루언서 C', '예시 인플루언서 D', '예시 인플루언서 E', '예시 인플루언서 F', '예시 인플루언서 G', '예시 인플루언서 H', '예시 인플루언서 I'];
    var rows = names.map(function (n, i) {
      var seller = i < 3;
      return {
        id: 'demo-' + i, key: 'ig:example_' + (i + 1), ig: 'example_' + (i + 1), name: n, contact_name: seller ? '담당 ' + (i + 1) : null, phone: null, email: null,
        platform: i === 7 ? 'youtube' : 'instagram', youtube: i === 7 ? '@example' : null, youtube_subs: i === 7 ? 42000 : null,
        followers: [8200, 23000, 61000, 120000, 540000, 15000, 33000, 9100, 270000, 48000, 77000, 12500][i], er: [5.1, 3.2, 2.4, 1.8, 1.1, 6.3, 4.4, 7.2, 1.5, 3.9, 2.8, 4.9][i],
        gender: '여성', bio: '예시 소개 글', category: null, category_auto: CATS[i % CATS.length], cat: CATS[i % CATS.length],
        tier: seller ? 'seller' : 'influencer', status: seller ? ['거래중', '대기', '보류'][i] : '대기', manager: seller ? '김담당' : null, memo: null, tags: [],
        sources: seller ? ['시트 셀러'] : [i % 2 ? '공구 수집' : '인플루언서 리스트'], deals: seller ? 3 - i : 0, last_deal: seller ? '2026.11' : null,
        last_contact_at: i < 4 ? new Date(Date.now() - i * 86400e3 * 3).toISOString() : null, link_id: i === 0 ? 'demo-link' : null,
        created_at: new Date(Date.now() - i * 86400e3).toISOString(), updated_at: new Date().toISOString(), deleted_at: null,
        fields: [['육아', '공구'], ['리빙', '음식'], ['건기식', '다이어트·운동'], ['뷰티'], ['패션', '주얼리·잡화'], ['육아', '교육'], ['음식', '리빙', '공구'], ['가전·테크'], ['여행', '일상'], ['반려동물'], ['리빙', '인테리어'], []][i],
        traits: ['30대 워킹맘 · 키즈템 공구 경험 많음', '신혼 살림 · 집밥 기록, 참여율 좋음', '홈트 · 건강식 루틴 공유', '뷰티 전공생 · 메이크업 리뷰', '데일리룩 · 액세서리 코디', '책육아 엄마 · 교구 추천', '집밥 · 살림템 공구 진행', '전자기기 언박싱 리뷰', '국내 여행 · 일상 브이로그', '강아지 두 마리와 일상', '작은 집 인테리어 · 수납', '소개 글 정보 부족'][i],
        analyzed_at: i < 11 ? new Date().toISOString() : null,
        src_meta: { avg_like: [420, 760, 1500, 2100, 5900, 950, 1450, 650, 4100, 1880, 2150, 610][i], ad_pct: [8, 12, 20, 35, 41, 5, 10, 22, 30, 6, 14, 0][i] }
      };
    });
    return {
      rows: rows,
      groups: [{ id: 'demo-g1', name: '콤부차 제안 예정', max_members: 50, memo: null, created_at: new Date().toISOString(), n: 5 }],
      members: { 'demo-g1': ['demo-3', 'demo-4', 'demo-5', 'demo-6', 'demo-7'] },
      offers: [{ id: 'demo-o1', title: '겨울 공구 제안 (예시)', group_id: 'demo-g1', brand: '브라이트비드', template: '{이름}님 안녕하세요! {브랜드} 공구 제안드려요 🙂\n{링크}', link_mode: 'each', link_url: null, status: '보내는 중', confirmed_at: new Date().toISOString(), created_at: new Date().toISOString() }],
      dms: [
        { id: 1, offer_id: 'demo-o1', seller_id: 'demo-3', ig: 'example_4', status: '보냄', text: '예시 인플루언서 A님 안녕하세요! …', sent_at: new Date(Date.now() - 3600e3).toISOString(), error: null, reply_text: null },
        { id: 2, offer_id: 'demo-o1', seller_id: 'demo-4', ig: 'example_5', status: '답장', text: '예시 인플루언서 B님 안녕하세요! …', sent_at: new Date(Date.now() - 7200e3).toISOString(), reply_text: '조건 알려 주세요!', error: null },
        { id: 3, offer_id: 'demo-o1', seller_id: 'demo-5', ig: 'example_6', status: '대기', text: '예시 인플루언서 C님 안녕하세요! …', sent_at: null, error: null, reply_text: null }
      ],
      settings: { send_on: false, day_max: 20, gap_min: 12, cooldown_days: 7, sender_ig: null, beat_at: null, beat_msg: null, import_at: null, import_msg: null }
    };
  })();
  function demoNote() { O.toast('예시 데이터예요 — SQL 을 실행하면 실제로 저장돼요'); }

  async function ready() {
    if (S.missing !== null) return;
    var r = await O.sb.from('cat_sm_settings').select('*').eq('id', 1).maybeSingle();
    S.missing = !!(r.error && O.isMissingTable(r.error));
    if (r.error && !S.missing) console.warn('[셀러]', r.error);
    S.settings = S.missing ? DEMO.settings : (r.data || DEMO.settings);
    O.banner(S.missing ? '셀러 데이터 표 준비 중 — 사장님이 supabase/office-sellers.sql 을 실행하면 켜져요 (지금은 예시 데이터)' : '', 'sellers');
  }
  function fail(r, what) { if (r && r.error) { console.warn(r.error); O.toast((what || '처리하지 못했어요') + ': ' + (r.error.message || ''), true); return true; } return false; }
  async function copyText(s) {
    try { await navigator.clipboard.writeText(s); return true; } catch (e) {
      var t = document.createElement('textarea'); t.value = s; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e2) { ok = false; } t.remove(); return ok;
    }
  }
  function num(n) { return n == null || n === '' ? '–' : Number(n).toLocaleString('ko-KR'); }
  function short(n) {
    if (n == null || n === '') return '–';
    n = Number(n); if (n >= 10000) return (Math.round(n / 1000) / 10).toLocaleString('ko-KR') + '만'; return n.toLocaleString('ko-KR');
  }
  function igLink(ig) { return ig ? '<a href="https://www.instagram.com/' + encodeURIComponent(ig) + '/" target="_blank" rel="noopener">@' + esc(ig) + '</a>' : '<span class="muted">인스타 없음</span>'; }
  function igCell(m) {
    var sm = m.src_meta || {};
    if (!m.ig) return '<span class="muted">' + (m.ig_miss ? '인스타 검색으로 못 찾음' : m.tier === 'seller' ? '인스타 찾는 중' : '인스타 없음') + '</span>';
    return igLink(m.ig) + (sm.ig_found === 'search' ? ' <span class="badge" title="' + esc(sm.ig_found_note || '') + '">검색으로 찾음</span>' : '');
  }

  /* ---------- 12-10 인스타 첫 화면 미리보기 (사진 · 이름 · 소개 · 숫자 · 최근 글 12개 — 인스타 프로필과 같은 모양) ---------- */
  var IGC = {};
  var IGP = { el: null, id: null, t: null, hide: null, poll: null };
  function igNum(n) {
    if (n == null) return '–';
    n = Number(n);
    if (n >= 1e8) return (Math.round(n / 1e7) / 10).toString().replace(/\.0$/, '') + '억';
    if (n >= 1e4) return (Math.round(n / 1e3) / 10).toString().replace(/\.0$/, '') + '만';
    return n.toLocaleString('ko-KR');
  }
  function igpHtml(m) {
    var u = m.ig || '', sm = m.src_meta || {};
    var head = '<div class="igp-top"><div class="igp-pic">' + (m.ig_pic ? '<img src="' + esc(m.ig_pic) + '" alt="" referrerpolicy="no-referrer">' : '<span>' + esc(((m.name || u || '?')[0] || '?').toUpperCase()) + '</span>') + '</div>' +
      '<div class="igp-meta"><div class="igp-user">' + esc(u || m.name || '') + (m.ig_verified ? '<span class="igp-ver" title="인증됨">✓</span>' : '') + bmBtn(m.id) + '</div>' +
      '<div class="igp-cnt"><span>게시물 <b>' + igNum(m.ig_posts) + '</b></span><span>팔로워 <b>' + igNum(m.followers) + '</b></span><span>팔로우 <b>' + igNum(m.ig_following) + '</b></span></div></div></div>';
    if (!u) return '<div class="igp">' + head + '<div class="igp-wait">' + (m.ig_miss ? '인스타 검색으로 못 찾았어요' : '인스타에서 \'' + esc(m.name || '') + '\' 찾는 중이에요 · 1분쯤 걸려요') + '</div></div>';
    if (!m.ig_at) return '<div class="igp">' + head + '<div class="igp-wait">인스타에서 불러오는 중이에요 · 1분쯤 걸려요</div></div>';
    var ext = m.ig_ext || '', extTxt = ext.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
    var bio = String(m.bio || '').split('\n').filter(function (l) { return !(extTxt && l.trim() && extTxt.indexOf(l.trim().replace(/\/$/, '')) === 0); }).join('\n');
    var body = '<div class="igp-body">' + (m.ig_full_name ? '<div class="igp-name">' + esc(m.ig_full_name) + '</div>' : '') +
      (bio ? '<div class="igp-bio">' + esc(bio) + '</div>' : '') +
      (ext ? '<a class="igp-link" href="' + esc(ext) + '" target="_blank" rel="noopener">' + esc(extTxt) + '</a>' : '') + '</div>';
    var grid;
    if (m.ig_private) grid = '<div class="igp-wait">비공개 계정입니다</div>';
    else if (!(m.ig_grid || []).length) grid = '<div class="igp-wait">게시물 없음</div>';
    else grid = '<div class="igp-grid">' + m.ig_grid.map(function (g) {
      return '<a href="https://www.instagram.com/' + (g.t === 'v' ? 'reel' : 'p') + '/' + esc(g.code) + '/" target="_blank" rel="noopener">' + (g.img ? '<img src="' + esc(g.img) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '') +
        (g.t === 'v' ? '<i class="igp-ic">▶</i>' : g.t === 'c' ? '<i class="igp-ic">❐</i>' : '') + '</a>';
    }).join('') + '</div>';
    var foot = '<div class="igp-foot"><span>' + (sm.ig_found === 'search' ? '<span class="badge" title="' + esc(sm.ig_found_note || '') + '">검색으로 찾음</span> ' : '') + esc(fmt.ago ? fmt.ago(m.ig_at) : '') + ' 읽음</span>' +
      '<span><a href="#" data-prof="' + esc(m.id) + '">분석 · 닮은 사람</a> · <a href="https://www.instagram.com/' + encodeURIComponent(u) + '/" target="_blank" rel="noopener">인스타그램에서 보기</a></span></div>';
    return '<div class="igp">' + head + body + grid + foot + '</div>';
  }
  function igpPlace(anchor) {
    var el = IGP.el, r = anchor.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    var left = r.right + 12; if (left + w > window.innerWidth - 8) left = Math.max(8, r.left - w - 12);
    var top = r.top - 20; if (top + h > window.innerHeight - 8) top = Math.max(8, window.innerHeight - h - 8);
    el.style.left = left + 'px'; el.style.top = top + 'px';
  }
  function igpHide() { if (IGP.el) IGP.el.remove(); IGP.el = null; IGP.id = null; clearInterval(IGP.poll); }
  async function igpRefresh(id) {
    var r = await O.sb.from('cat_sellers_master').select(COLS).eq('id', id).maybeSingle();
    if (r && r.data) {
      IGC[id] = r.data;
      IF.rows = IF.rows.map(function (x) { return x.id === id ? r.data : x; });
      if (r.data.ig_at || r.data.ig_miss) {
        clearInterval(IGP.poll);
        $$('[data-card="' + id + '"] .m-sellers-av').forEach(function (a) { a.outerHTML = avatar(r.data); });
      }
      if (IGP.id === id && IGP.el) { IGP.el.innerHTML = igpHtml(r.data); }
    }
  }
  function igpShow(anchor, id) {
    var m = IGC[id]; if (!m) return;
    if (IGP.id !== id) igpHide();
    if (!IGP.el) {
      IGP.el = document.createElement('div'); IGP.el.className = 'm-sellers-igpop';
      IGP.el.addEventListener('mouseenter', function () { clearTimeout(IGP.hide); });
      IGP.el.addEventListener('mouseleave', function () { IGP.hide = setTimeout(igpHide, 200); });
      document.body.appendChild(IGP.el);
    }
    IGP.id = id; IGP.el.innerHTML = igpHtml(m); igpPlace(anchor);
    var stale = !m.ig_at || (Date.now() - new Date(m.ig_at).getTime() > 30 * 864e5);
    if (!demo() && !m.ig_miss && stale) {
      O.sb.rpc('cat_sm_ig_want', { p_id: id }).then(function () {}, function () {});
      clearInterval(IGP.poll); var n = 0;
      IGP.poll = setInterval(function () { if (++n > 30 || IGP.id !== id) return clearInterval(IGP.poll); igpRefresh(id); }, 8000);
    }
  }
  document.addEventListener('mouseover', function (e) {
    var a = e.target.closest && e.target.closest('[data-igp]');
    if (!a) return;
    clearTimeout(IGP.hide); clearTimeout(IGP.t);
    var id = a.getAttribute('data-igp');
    IGP.t = setTimeout(function () { if (a.isConnected) igpShow(a, id); }, 220);
  });
  document.addEventListener('mouseout', function (e) {
    var a = e.target.closest && e.target.closest('[data-igp]');
    if (!a || (e.relatedTarget && a.contains(e.relatedTarget))) return;
    clearTimeout(IGP.t); IGP.hide = setTimeout(igpHide, 250);
  });
  window.addEventListener('hashchange', igpHide);

  /* ---------- 12-10 사장님 "인스타 프로필 옆에 바로바로 그룹핑 — 북마크 · 저장 마크" ---------- */
  var MEM = {};   // 사람 id → { 그룹 id: true }
  var BM_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20 22 12 14.5 4 22V3.5A1.5 1.5 0 0 1 5.5 2h13A1.5 1.5 0 0 1 20 3.5Z" fill="var(--bmf,none)" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
  function bmOn(id) { var g = MEM[id]; return !!g && Object.keys(g).length > 0; }
  function bmBtn(id) { return '<button type="button" class="m-sellers-bm' + (bmOn(id) ? ' on' : '') + '" data-bm="' + esc(id) + '" title="그룹에 저장" aria-label="그룹에 저장">' + BM_SVG + '</button>'; }
  function bmPaint(id) { $$('[data-bm="' + id + '"]').forEach(function (b) { b.classList.toggle('on', bmOn(id)); var n = MEM[id] ? Object.keys(MEM[id]).length : 0; b.title = n ? n + '개 그룹에 저장됨' : '그룹에 저장'; }); }
  async function bmLoad(rows) {
    if (demo()) { Object.keys(DEMO.members).forEach(function (g) { DEMO.members[g].forEach(function (id) { (MEM[id] = MEM[id] || {})[g] = true; }); }); rows.forEach(function (m) { bmPaint(m.id); }); return; }
    var ids = rows.map(function (m) { return m.id; }).filter(function (id) { return !MEM[id]; });
    for (var i = 0; i < ids.length; i += 150) {
      var part = ids.slice(i, i + 150);
      var r = await O.sb.from('cat_sm_group_members').select('seller_id,group_id').in('seller_id', part);
      if (r.error) return;
      part.forEach(function (id) { MEM[id] = MEM[id] || {}; });
      (r.data || []).forEach(function (x) { (MEM[x.seller_id] = MEM[x.seller_id] || {})[x.group_id] = true; });
      part.forEach(bmPaint);
    }
  }
  var BMP = null;
  function bmClose() { if (BMP) BMP.remove(); BMP = null; }
  async function bmOpen(btn, id) {
    bmClose();
    BMP = document.createElement('div'); BMP.className = 'm-sellers-bmpop'; BMP.innerHTML = '<div class="m-sellers-bmh">그룹에 저장</div><div class="muted small" style="padding:8px 12px">불러오는 중…</div>';
    document.body.appendChild(BMP); bmPlace(btn);
    await loadGroups(); if (!MEM[id]) await bmLoad([{ id: id }]);
    if (!BMP) return;
    var mine = MEM[id] || {};
    BMP.innerHTML = '<div class="m-sellers-bmh">그룹에 저장</div><div class="m-sellers-bml">' + (S.groups.length ? S.groups.map(function (g) {
      return '<label><input type="checkbox" data-bmg="' + esc(g.id) + '"' + (mine[g.id] ? ' checked' : '') + '><span>' + esc(g.name) + '</span><small>' + g.n + '/' + g.max_members + '</small></label>';
    }).join('') : '<div class="muted small" style="padding:6px 12px">아직 그룹이 없어요</div>') + '</div>' +
      '<form class="m-sellers-bmn"><input class="input" name="g" placeholder="새 그룹 이름" maxlength="40"><button class="btn sm pri" type="submit">만들고 저장</button></form>';
    bmPlace(btn);
    BMP.onchange = async function (e) {
      var c = e.target.closest('[data-bmg]'); if (!c) return;
      var gid = c.dataset.bmg, g = S.groups.find(function (x) { return x.id === gid; });
      c.disabled = true;
      if (c.checked) {
        if (demo()) { (DEMO.members[gid] = DEMO.members[gid] || []).push(id); }
        else { var r = await O.sb.rpc('cat_sm_group_add', { p_group: gid, p_ids: [id] }); if (fail(r, '저장하지 못했어요')) { c.checked = false; c.disabled = false; return; } if (r.data && r.data.full) { O.toast(g.name + ' 인원이 다 찼어요'); c.checked = false; c.disabled = false; return; } }
        (MEM[id] = MEM[id] || {})[gid] = true; g.n++; O.toast(g.name + '에 저장했어요');
      } else {
        if (demo()) { DEMO.members[gid] = (DEMO.members[gid] || []).filter(function (x) { return x !== id; }); }
        else { var d = await O.sb.from('cat_sm_group_members').delete().eq('group_id', gid).eq('seller_id', id); if (fail(d, '빼지 못했어요')) { c.checked = true; c.disabled = false; return; } }
        if (MEM[id]) delete MEM[id][gid]; g.n = Math.max(0, g.n - 1); O.toast(g.name + '에서 뺐어요');
      }
      c.disabled = false; var sm = c.parentNode.querySelector('small'); if (sm) sm.textContent = g.n + '/' + g.max_members;
      bmPaint(id);
    };
    BMP.onsubmit = async function (e) {
      e.preventDefault();
      var name = BMP.querySelector('[name="g"]').value.trim(); if (!name) return;
      var wrap = document.createElement('div'); wrap.innerHTML = '<input name="gname"><input name="gmax" value="100"><div data-err hidden></div>';
      wrap.querySelector('[name="gname"]').value = name;
      var g = await createGroup(wrap);
      if (!g) { O.toast(wrap.querySelector('[data-err]').textContent || '그룹을 만들지 못했어요'); return; }
      g.n = 0; S.groups.unshift(g);
      if (!demo()) { var r = await O.sb.rpc('cat_sm_group_add', { p_group: g.id, p_ids: [id] }); if (fail(r, '저장하지 못했어요')) return; } else { DEMO.members[g.id] = [id]; }
      g.n = 1; (MEM[id] = MEM[id] || {})[g.id] = true; bmPaint(id); O.toast(g.name + ' 그룹을 만들고 저장했어요');
      bmOpen(btn, id);
    };
  }
  function bmPlace(btn) {
    if (!BMP) return;
    var r = btn.getBoundingClientRect(), w = BMP.offsetWidth, h = BMP.offsetHeight;
    var left = Math.min(r.left, window.innerWidth - w - 8), top = r.bottom + 6; if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
    BMP.style.left = Math.max(8, left) + 'px'; BMP.style.top = top + 'px';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-bm]');
    if (b) { e.preventDefault(); e.stopPropagation(); var id = b.getAttribute('data-bm'); if (BMP && BMP.dataset.for === id) return bmClose(); bmOpen(b, id).then(function () { if (BMP) BMP.dataset.for = id; }); return; }
    if (BMP && !BMP.contains(e.target)) bmClose();
  }, true);
  window.addEventListener('hashchange', bmClose);

  /* ---------- 12-10 사장님 "인플루언서 프로필에 분석도 넣어줘 · 닮은 사람도 찾아주고" — 상세 창 ---------- */
  var PROF_COLS = COLS + ',ig_feed,ig_insight,ig_insight_at';
  var PF = { id: null, el: null, mode: 'all', sellerOnly: false, bands: null, poll: null };
  var GG_RE = /공구|공동구매|오픈\s*예정|마감\s*임박|마켓\s*오픈|프로필\s*링크|#광고|유료\s*광고/;
  function pfClose() { if (PF.el) PF.el.remove(); PF.el = null; PF.id = null; clearInterval(PF.poll); document.body.classList.remove('m-sellers-pfopen'); }
  function monthsBack(n) { var out = [], d = new Date(); d.setDate(1); for (var i = n - 1; i >= 0; i--) { var x = new Date(d.getFullYear(), d.getMonth() - i, 1); out.push(x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2)); } return out; }
  function bars(vals, opts) {
    var mx = Math.max.apply(null, vals.concat([1]));
    return '<div class="pf-bars">' + vals.map(function (v, i) { return '<i class="' + (opts && opts.hi === i ? 'hi' : '') + '" style="height:' + Math.max(4, Math.round(v / mx * 100)) + '%" title="' + esc(opts && opts.tip ? opts.tip(v, i) : v) + '"></i>'; }).join('') + '</div>' +
      (opts && opts.from ? '<div class="pf-barax"><span>' + esc(opts.from) + '</span><span>' + esc(opts.to || '') + '</span></div>' : '');
  }
  function mlabel(ym) { return Number(ym.slice(5)) + '월'; }
  function pfStats(m) {
    var feed = (m.ig_feed || []).slice().sort(function (a, b) { return b.at - a.at; });
    if (!feed.length) return '<div class="pf-stat empty">' + (m.ig_private ? '비공개 계정이라 글을 볼 수 없어요' : '글 자료를 읽는 중이에요 · 1~2분') + '</div>';
    var now = Date.now() / 1000, day = 86400, ms = monthsBack(6), lastD = new Date(feed[0].at * 1000), toLbl = (lastD.getMonth() + 1) + '.' + lastD.getDate() + '까지';
    var ym = function (t) { var d = new Date(t * 1000); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); };
    var perM = ms.map(function (k) { return feed.filter(function (p) { return ym(p.at) === k; }).length; });
    var idle = Math.floor((now - feed[0].at) / day);
    var span = Math.max(1, (feed[0].at - feed[feed.length - 1].at) / day), rate = feed.length > 1 ? Math.round((feed.length - 1) / span * 30) : 0;
    var post = '<div class="pf-stat"><small>올린 글</small><div class="pf-sv">' + (idle >= 14 ? '<b>' + idle + '일째</b> 쉬는 중' : '한 달 <b>' + rate + '</b>개쯤') + '</div><div class="pf-ss">' + (idle >= 14 ? '그 전엔 한 달 ' + rate + '개쯤' : '마지막 글 ' + (idle ? idle + '일 전' : '오늘')) + '</div>' +
      bars(perM, { from: mlabel(ms[0]), to: toLbl, tip: function (v, i) { return mlabel(ms[i]) + ' ' + v + '개'; } }) + '</div>';
    var withL = feed.filter(function (p) { return p.l != null && !p.pin; });
    var like;
    if (!withL.length) like = '<div class="pf-stat"><small>좋아요</small><div class="pf-sv">숨김</div><div class="pf-ss">이 계정은 좋아요 수를 가려 뒀어요 · 댓글 글마다 ' + Math.round(feed.reduce(function (a, p) { return a + (p.cm || 0); }, 0) / feed.length) + '개</div></div>';
    else {
      var avg = Math.round(withL.reduce(function (a, p) { return a + p.l; }, 0) / withL.length);
      var band = m.followers < 1e4 ? '1만 미만' : m.followers < 5e4 ? '1만~5만' : m.followers < 1e5 ? '5만~10만' : m.followers < 5e5 ? '10만~50만' : '50만 이상';
      var b = (PF.bands || []).find(function (x) { return x.band === band; });
      var chron = withL.slice(0, 12).reverse();
      like = '<div class="pf-stat"><small>좋아요</small><div class="pf-sv">글마다 <b>' + num(avg) + '</b>개</div><div class="pf-ss">' + (b && b.n >= 5 ? '팔로워 ' + band + ' 보통 ' + num(b.med) + '개' : '참여율 ' + (m.followers ? (Math.round(avg / m.followers * 1000) / 10) + '%' : '–')) + '</div>' +
        bars(chron.map(function (p) { return p.l; }), { from: mlabel(ym(chron[0].at)), to: toLbl, tip: function (v, i) { var d = new Date(chron[i].at * 1000); return (d.getMonth() + 1) + '.' + d.getDate() + ' ♥' + v; } }) + '</div>';
    }
    var gg = feed.filter(function (p) { return p.pp || GG_RE.test(p.cap || ''); });
    var gg6 = gg.filter(function (p) { return now - p.at < 183 * day; });
    var ggM = ms.map(function (k) { return gg.filter(function (p) { return ym(p.at) === k; }).length; });
    var gong = '<div class="pf-stat"><small>공구 · 광고</small><div class="pf-sv">' + (gg6.length ? '최근 글 중 <b>' + gg6.length + '</b>개' : '흔적 <b>없음</b>') + '</div><div class="pf-ss">읽은 글 ' + feed.length + '개 중 · 협찬 표시 ' + feed.filter(function (p) { return p.pp; }).length + '개</div>' +
      bars(ggM, { from: mlabel(ms[0]), to: toLbl, tip: function (v, i) { return mlabel(ms[i]) + ' ' + v + '개'; } }) + '</div>';
    return post + like + gong;
  }
  function pfAnalysis(m) {
    var a = m.ig_insight;
    if (!a) return '<div class="pf-ana"><h2>' + esc(m.traits || '분석 중이에요') + '</h2><p class="muted">' + (m.ig_feed ? '맥미니가 글과 사진을 보고 분석하는 중이에요 · 몇 분 걸려요' : '인스타에서 프로필 · 글을 읽는 중이에요 · 1~2분 뒤 분석까지 채워져요') + '</p>' +
      (m.bio ? '<p class="pf-bio">' + esc(m.bio) + '</p>' : '') + '</div>';
    return '<div class="pf-ana"><h2>' + esc(a.title || '') + '</h2><p>' + esc(a.summary || '') + '</p>' +
      ((a.themes || []).length ? '<div class="pf-chips">' + a.themes.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' : '') +
      '<dl class="pf-dl">' + ((a.brands || []).length ? '<dt>공구 · 협찬 브랜드</dt><dd>' + a.brands.map(esc).join(' · ') + '</dd>' : '') +
      ((a.tone || []).length ? '<dt>사진 톤 · 연출</dt><dd>' + a.tone.map(esc).join(' · ') + '</dd>' : '') +
      (a.voice ? '<dt>글 말투</dt><dd>' + esc(a.voice) + '</dd>' : '') +
      ((a.words || []).length ? '<dt>자주 쓰는 글</dt><dd>' + a.words.map(esc).join(' · ') + '</dd>' : '') + '</dl>' +
      '<div class="muted small">분석 ' + esc(fmt.ago ? fmt.ago(m.ig_insight_at) : '') + ' · 맥미니 오푸스가 소개 · 최근 글 · 사진을 보고 정리</div></div>';
  }
  function pfPhotos(m) {
    var g = m.ig_grid || [], feed = m.ig_feed || [], last = feed.length ? new Date(Math.max.apply(null, feed.map(function (p) { return p.at; })) * 1000) : null;
    return '<div class="pf-sech"><b>사진</b> <span>' + g.length + '장</span>' + (last ? ' · 최근 사진 <b>' + (last.getMonth() + 1) + '.' + last.getDate() + '</b>' : '') + ' · <span class="muted">누르면 인스타에서 보기</span></div>' +
      (m.ig_private ? '<div class="pf-stat empty">비공개 계정입니다</div>' : '<div class="pf-photos">' + g.map(function (x) {
        return '<a href="https://www.instagram.com/' + (x.t === 'v' ? 'reel' : 'p') + '/' + esc(x.code) + '/" target="_blank" rel="noopener">' + (x.img ? '<img src="' + esc(x.img) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '') + (x.t === 'v' ? '<i class="igp-ic">▶</i>' : x.t === 'c' ? '<i class="igp-ic">❐</i>' : '') + '</a>';
      }).join('') + '</div>');
  }
  var SIM_MODES = [['all', '종합', '사진 · 주제 · 글 · 규모를 모두 본 닮은 계정'], ['theme', '테마', '다루는 주제가 겹치는 계정'], ['tone', '톤·연출', '사진 톤 · 연출이 닮은 계정'], ['words', '글', '글 형식 · 말투가 닮은 계정']];
  async function pfSimilar(m) {
    var box = PF.el && PF.el.querySelector('#pfSim'); if (!box) return;
    var mode = SIM_MODES.find(function (x) { return x[0] === PF.mode; });
    box.innerHTML = '<div class="pf-sech"><b>닮은 사람</b> <span id="pfSimN"></span> · <span class="muted">닮은 순 · 누르면 그 사람 화면으로</span></div>' +
      '<div class="pf-tabs">' + SIM_MODES.map(function (x) { return '<button type="button" data-sim="' + x[0] + '" class="' + (x[0] === PF.mode ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="pf-simsub"><span class="muted small">지금: ' + esc(mode[2]) + '</span><label class="pf-tg"><input type="checkbox" data-simsel' + (PF.sellerOnly ? ' checked' : '') + '><span></span>우리 셀러만</label></div><div class="pf-sims"><div class="muted small">찾는 중…</div></div>';
    if (demo()) { box.querySelector('.pf-sims').innerHTML = '<div class="muted small">예시 데이터에는 없어요</div>'; return; }
    var id = m.id, r = await O.sb.rpc('cat_sm_similar', { p_id: id, p_mode: PF.mode, p_seller_only: PF.sellerOnly, p_n: 24 });
    if (PF.id !== id) return;
    var list = box.querySelector('.pf-sims');
    if (r.error) { list.innerHTML = '<div class="muted small">닮은 사람을 찾지 못했어요: ' + esc(r.error.message) + '</div>'; return; }
    var rows = (r.data || []).filter(function (x) { return x.score > 0; });
    $('#pfSimN', box).innerHTML = '<b>' + rows.length + '</b>명';
    if (!rows.length) { list.innerHTML = '<div class="muted small" style="padding:16px 0">' + (m.ig_insight ? '아직 비교할 분석된 사람이 적어요 · 분석이 쌓이면 늘어나요' : '이 사람 분석이 끝나면 닮은 사람이 나와요') + '</div>'; return; }
    list.innerHTML = rows.map(function (x) {
      var g = (x.grid || []).slice(0, 9);
      return '<div class="pf-sim" data-prof="' + esc(x.id) + '"><div class="pf-simg">' + (g.length ? g.map(function (t) { return t.img ? '<img src="' + esc(t.img) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '<i></i>'; }).join('') : '<div class="pf-simph">' + (x.ig_pic ? '<img src="' + esc(x.ig_pic) + '" alt="">' : '사진 읽는 중') + '</div>') + '</div>' +
        '<div class="pf-simn">' + esc(x.ig_full_name || x.name || x.ig) + (x.tier === 'seller' ? ' <span class="badge ok">우리 셀러</span>' : '') + bmBtn(x.id) + '</div>' +
        '<div class="pf-simm">@' + esc(x.ig) + ' · 팔로워 ' + short(x.followers) + '</div><div class="pf-simw">' + esc(x.why || '') + '</div></div>';
    }).join('');
    bmLoad(rows);
    // 사진이 아직 없는 닮은 사람은 맥미니에 먼저 읽어 달라고 (위 6명만)
    rows.filter(function (x) { return !(x.grid || []).length; }).slice(0, 6).forEach(function (x) { O.sb.rpc('cat_sm_ig_want', { p_id: x.id }).then(function () {}, function () {}); });
  }
  async function pfLoad(id) {
    var r = await O.sb.from('cat_sellers_master').select(PROF_COLS).eq('id', id).maybeSingle();
    return r && r.data;
  }
  function pfRender(m) {
    if (!PF.el) return;
    var a = m.ig_insight || {}, u = m.ig;
    PF.el.querySelector('.pf-in').innerHTML =
      '<div class="pf-head"><div class="pf-pic">' + (m.ig_pic ? '<img src="' + esc(m.ig_pic) + '" alt="" referrerpolicy="no-referrer">' : '<span>' + esc(((m.name || u || '?')[0] || '?').toUpperCase()) + '</span>') + '</div>' +
      '<div class="pf-hm"><h1>' + esc(m.ig_full_name || m.name || u || '') + '</h1><div class="pf-hs">' + (u ? '<a href="https://www.instagram.com/' + encodeURIComponent(u) + '/" target="_blank" rel="noopener">@' + esc(u) + ' ↗</a> · ' : '') + '팔로워 ' + short(m.followers) + (m.tier === 'seller' ? ' · <span class="badge ok">우리 셀러</span>' : '') + ((m.src_meta || {}).ig_found === 'search' ? ' · <span class="badge" title="' + esc(m.src_meta.ig_found_note || '') + '">검색으로 찾음</span>' : '') + '</div>' +
      '<div class="pf-tags">' + (m.fields || []).map(function (f) { return '<span>' + esc(f) + '</span>'; }).join('') + (a.kind ? '<span class="ol">계정 종류 · ' + esc(a.kind) + '</span>' : '') + '</div></div>' +
      '<div class="pf-acts">' + (u ? '<a class="btn" href="https://www.instagram.com/' + encodeURIComponent(u) + '/" target="_blank" rel="noopener">인스타그램에서 보기 ↗</a>' : '') +
      '<button type="button" class="btn pf-save" data-bm="' + esc(m.id) + '">' + BM_SVG + '<span>그룹에 저장</span></button>' +
      '<a class="btn pri" href="#/offers">제안 쓰기</a><button type="button" class="pf-x" data-pfx aria-label="닫기">×</button></div></div>' +
      '<div class="pf-top">' + pfAnalysis(m) + '<div class="pf-stats">' + pfStats(m) + '</div></div>' +
      '<div class="pf-bottom"><div>' + pfPhotos(m) + '</div><div id="pfSim"></div></div>';
    bmLoad([m]);
    pfSimilar(m);
  }
  async function openProf(id) {
    igpHide(); bmClose();
    if (!PF.el) {
      PF.el = document.createElement('div'); PF.el.className = 'm-sellers-pf';
      PF.el.innerHTML = '<div class="pf-bg" data-pfx></div><div class="pf-panel"><div class="pf-in"><div class="muted" style="padding:40px">불러오는 중…</div></div></div>';
      document.body.appendChild(PF.el); document.body.classList.add('m-sellers-pfopen');
      PF.el.addEventListener('click', function (e) {
        if (e.target.closest('[data-pfx]')) return pfClose();
        var t = e.target.closest('[data-sim]'); if (t) { PF.mode = t.dataset.sim; var m0 = IGC[PF.id]; if (m0) pfSimilar(m0); return; }
      });
      PF.el.addEventListener('change', function (e) { if (e.target.closest('[data-simsel]')) { PF.sellerOnly = e.target.checked; var m0 = IGC[PF.id]; if (m0) pfSimilar(m0); } });
    }
    PF.id = id; PF.el.querySelector('.pf-panel').scrollTop = 0;
    if (IGC[id]) pfRender(IGC[id]);
    if (demo()) return;
    if (!PF.bands) O.sb.rpc('cat_sm_like_bands').then(function (r) { PF.bands = (r && r.data) || []; if (PF.id && IGC[PF.id]) PF.el && PF.el.querySelector('.pf-stats') && (PF.el.querySelector('.pf-stats').innerHTML = pfStats(IGC[PF.id])); });
    var m = await pfLoad(id); if (!m || PF.id !== id) return;
    IGC[id] = m; pfRender(m);
    clearInterval(PF.poll);
    if (!m.ig_insight || !m.ig_feed) {
      if (!m.ig_feed || !m.ig_at) O.sb.rpc('cat_sm_ig_want', { p_id: id }).then(function () {}, function () {});
      var n = 0; PF.poll = setInterval(async function () {
        if (++n > 40 || PF.id !== id) return clearInterval(PF.poll);
        var x = await pfLoad(id); if (!x || PF.id !== id) return;
        var changed = !!x.ig_feed !== !!IGC[id].ig_feed || !!x.ig_insight !== !!IGC[id].ig_insight;
        IGC[id] = x; if (changed) pfRender(x);
        if (x.ig_insight) clearInterval(PF.poll);
      }, 15000);
    }
  }
  document.addEventListener('click', function (e) {
    var p = e.target.closest && e.target.closest('[data-prof]');
    if (!p || e.target.closest('[data-bm]') || e.target.closest('input')) return;
    e.preventDefault(); e.stopPropagation();
    openProf(p.getAttribute('data-prof'));
  }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && PF.el) pfClose(); });
  window.addEventListener('hashchange', pfClose);

  function srcBadges(a) { return (a || []).map(function (s) { return '<span class="badge">' + esc(s) + '</span>'; }).join(' '); }
  function fieldBadges(m, empty) {
    var a = m.fields || [];
    if (!a.length) return empty ? '<span class="muted small">' + (m.analyzed_at ? '분야 없음' : '분석 전') + '</span>' : '';
    return '<span class="m-sellers-fields">' + a.map(function (f) { return '<span class="badge m-sellers-f f-' + ((FIELDS.indexOf(f) % 8) + 8) % 8 + '">' + esc(f) + '</span>'; }).join('') + '</span>';
  }
  function stBadge(s) { return '<span class="badge ' + (ST_CLS[s] || '') + '">' + esc(s) + '</span>'; }
  function kpi(l, v, unit, s) { return '<div class="card kpi"><div class="l">' + esc(l) + '</div><div class="v num">' + v + '<small>' + unit + '</small></div><div class="s">' + esc(s || '') + '</div></div>'; }
  function opts(list, cur) { return list.map(function (x) { var v = Array.isArray(x) ? x[0] : x, l = Array.isArray(x) ? x[1] : x; return '<option value="' + esc(v) + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join(''); }
  function chips(name, list, cur) {
    return '<div class="chips" data-chips="' + name + '">' + list.map(function (x) {
      var v = Array.isArray(x) ? x[0] : x, l = Array.isArray(x) ? x[1] : x;
      return '<button type="button" class="chip' + (String(cur) === String(v) ? ' on' : '') + '" data-v="' + esc(v) + '">' + esc(l) + '</button>';
    }).join('') + '</div>';
  }

  /* ---------- 명단 읽기 (서버에서 거름 · 쪽 나눔) ---------- */
  function applyFilter(q, f) {
    q = q.is('deleted_at', null);
    if (f.tier) q = q.eq('tier', f.tier);
    if (f.status) q = q.eq('status', f.status);
    if (f.source) q = q.contains('sources', [f.source]);
    if (f.cat) q = q.eq('cat', f.cat);
    if (f.field === '_none') q = q.eq('fields', '{}');
    else if (f.field) q = q.contains('fields', [f.field]);
    if (f.fields && f.fields.length) q = q.overlaps('fields', f.fields);
    if (f.gender) q = q.eq('gender', f.gender);
    if (f.gonggu === 'y') q = q.or('deals.gt.0,fields.cs.{공구}');
    if (f.plat === 'instagram') q = q.not('ig', 'is', null);
    else if (f.plat === 'youtube') q = q.or('platform.eq.youtube,youtube.not.is.null');
    else if (f.plat) q = q.eq('platform', f.plat);
    if (f.band) { var b = f.band.split('-'); if (b[0]) q = q.gte('followers', +b[0]); if (b[1]) q = q.lt('followers', +b[1]); }
    if (f.er) q = q.gte('er', +f.er);
    if (f.text) {
      var t = f.text.replace(/[,()*%]/g, ' ').trim();
      if (t) q = q.or('name.ilike.*' + t + '*,ig.ilike.*' + t.replace(/^@/, '') + '*,contact_name.ilike.*' + t + '*,manager.ilike.*' + t + '*,bio.ilike.*' + t + '*' + (COLS.indexOf(NEW_COLS) > 0 ? ',traits.ilike.*' + t + '*' : ''));
    }
    if (f.sort === 'reco') return q.order('deals', { ascending: false }).order('er', { ascending: false, nullsFirst: false }).order('followers', { ascending: false, nullsFirst: false }).order('id');
    var so = { recent: ['updated_at', false], followers: ['followers', false], contact: ['last_contact_at', false], deals: ['deals', false], name: ['name', true], er: ['er', false] }[f.sort || 'recent'];
    return q.order(so[0], { ascending: so[1], nullsFirst: false }).order('id');
  }
  function demoFilter(f) {
    var rows = DEMO.rows.filter(function (m) {
      if (m.deleted_at) return false;
      if (f.tier && m.tier !== f.tier) return false;
      if (f.status && m.status !== f.status) return false;
      if (f.source && (m.sources || []).indexOf(f.source) < 0) return false;
      if (f.cat && m.cat !== f.cat) return false;
      if (f.field === '_none' && (m.fields || []).length) return false;
      if (f.field && f.field !== '_none' && (m.fields || []).indexOf(f.field) < 0) return false;
      if (f.fields && f.fields.length && !(m.fields || []).some(function (x) { return f.fields.indexOf(x) >= 0; })) return false;
      if (f.gender && m.gender !== f.gender) return false;
      if (f.gonggu === 'y' && !(m.deals > 0 || (m.fields || []).indexOf('공구') >= 0)) return false;
      if (f.plat === 'instagram' && !m.ig) return false;
      if (f.plat === 'youtube' && !(m.platform === 'youtube' || m.youtube)) return false;
      if (f.plat && f.plat !== 'instagram' && f.plat !== 'youtube' && m.platform !== f.plat) return false;
      if (f.band) { var b = f.band.split('-'); if (b[0] && !(m.followers >= +b[0])) return false; if (b[1] && !(m.followers < +b[1])) return false; }
      if (f.er && !(m.er >= +f.er)) return false;
      if (f.text) { var t = f.text.toLowerCase().replace(/^@/, ''); if ([m.name, m.ig, m.contact_name, m.manager, m.bio, m.traits].join(' ').toLowerCase().indexOf(t) < 0) return false; }
      return true;
    });
    var key = { reco: 'deals', recent: 'updated_at', followers: 'followers', contact: 'last_contact_at', deals: 'deals', name: 'name', er: 'er' }[f.sort || 'recent'];
    rows.sort(function (a, b) { var x = a[key], y = b[key]; if (x == null) return 1; if (y == null) return -1; return f.sort === 'name' ? String(x).localeCompare(String(y)) : (x < y ? 1 : x > y ? -1 : 0); });
    return rows;
  }
  // 새 칸(분야 · 특징)을 넣는 SQL 을 아직 안 돌렸으면 옛 칸으로 다시 읽음 (목록이 안 깨지게)
  var NEW_COLS = ',fields,traits,analyzed_at';
  function noNewCols(r) { return r && r.error && /fields|traits|analyzed_at/.test(r.error.message || '') && COLS.indexOf(NEW_COLS) > 0; }
  async function fetchPage(f, page, size) {
    size = size || PAGE;
    if (demo()) { var all = demoFilter(f); return { rows: all.slice(page * size, page * size + size), total: all.length }; }
    var r = await applyFilter(O.sb.from('cat_sellers_master').select(COLS, { count: 'exact' }), f).range(page * size, page * size + size - 1);
    if (noNewCols(r)) { COLS = COLS.replace(NEW_COLS, ''); if (f.field) { f.field = ''; } return fetchPage(f, page, size); }
    if (fail(r, '명단을 불러오지 못했어요')) return { rows: [], total: 0 };
    (r.data || []).forEach(function (m) { IGC[m.id] = m; });
    return { rows: r.data || [], total: r.count || 0 };
  }
  async function fetchAll(f, onProgress) {
    if (demo()) return demoFilter(f);
    var out = [];
    for (var p = 0; p < 30; p++) {
      var r = await applyFilter(O.sb.from('cat_sellers_master').select(COLS), f).range(p * 1000, p * 1000 + 999);
      if (noNewCols(r)) { COLS = COLS.replace(NEW_COLS, ''); f.field = ''; p--; continue; }
      if (fail(r, '받지 못했어요')) break;
      out = out.concat(r.data || []); if (onProgress) onProgress(out.length);
      if (!r.data || r.data.length < 1000) break;
    }
    return out;
  }
  async function countOf(f) {
    if (demo()) return demoFilter(f).length;
    var r = await applyFilter(O.sb.from('cat_sellers_master').select('id', { count: 'exact', head: true }), f);
    return r.error ? 0 : (r.count || 0);
  }
  async function loadGroups() {
    if (demo()) { S.groups = DEMO.groups.map(function (g) { return Object.assign({}, g, { n: (DEMO.members[g.id] || []).length }); }); return S.groups; }
    var r = await O.sb.from('cat_sm_groups').select('*, cat_sm_group_members(count)').is('deleted_at', null).order('created_at', { ascending: false });
    if (fail(r, '그룹을 불러오지 못했어요')) { S.groups = []; return S.groups; }
    S.groups = (r.data || []).map(function (g) { g.n = g.cat_sm_group_members && g.cat_sm_group_members[0] ? g.cat_sm_group_members[0].count : 0; return g; });
    return S.groups;
  }

  /* ================= 1) 셀러 ================= */
  var SL = { f: { tier: 'seller', status: '', source: '', sort: 'recent', text: '' }, page: 0, rows: [], total: 0, sel: {} };

  async function renderSellers(el, p) {
    await ready();
    if (p.query.all) SL.f.tier = '';
    el.innerHTML =
      '<div class="head"><div><h1>셀러</h1><p>우리 셀러 · 신청 · 링크 받은 사람과 인플루언서를 인스타 아이디 기준으로 한 명단에 모았어요</p></div>' +
      '<div class="acts"><button class="btn" type="button" data-act="csv"><i data-i="down"></i>엑셀(CSV) 받기</button>' +
      '<button class="btn" type="button" data-act="pull" title="공구 사이트의 셀러 신청 · 공구 신청 · 링크 수신자를 지금 합치기"><i data-i="refresh"></i>사이트 신청 합치기</button>' +
      '<button class="btn pri" type="button" data-act="new"><i data-i="plus"></i>셀러 등록</button></div></div>' +
      '<div class="kpis" id="slKpis">' + kpi('우리 셀러', '…', '명') + kpi('거래중', '…', '명') + kpi('인플루언서 명단', '…', '명') + kpi('이번 달 공구', '…', '명') + '</div>' +
      '<div class="card m-sellers-filters">' +
      chips('tier', [['seller', '우리 셀러'], ['influencer', '인플루언서'], ['', '전체']], SL.f.tier) +
      chips('status', [['', '모든 상태']].concat(STATUS.map(function (s) { return [s, s]; })), SL.f.status) +
      '<div class="m-sellers-sel"><select class="input" data-f="source"><option value="">모든 출처</option>' + opts(SOURCES, SL.f.source) + '</select>' +
      '<select class="input" data-f="sort">' + opts([['recent', '최근 바뀐 순'], ['followers', '팔로워 많은 순'], ['contact', '최근 연락 순'], ['deals', '공구 많은 순'], ['name', '이름 순']], SL.f.sort) + '</select></div>' +
      '<div class="m-sellers-meta muted small" id="slMeta"></div></div>' +
      '<div class="card" id="slBody"><div class="empty">불러오는 중…</div></div>';
    O.onSearch(function (q) { SL.f.text = q; SL.page = 0; drawSellers(); }, '이름 · @아이디 · 담당자 · 소개 검색');
    el.onclick = onSellersClick;
    el.onchange = function (e) {
      var s = e.target.closest('[data-f]'); if (s) { SL.f[s.dataset.f] = s.value; SL.page = 0; drawSellers(); return; }
      var st = e.target.closest('[data-status]'); if (st) setStatus(st.closest('tr').dataset.id, st.value);
    };
    drawSellers(); drawKpis();
    var meta = $('#slMeta');
    if (meta && S.settings && S.settings.import_at) { meta.textContent = '명단 갱신 ' + fmt.ago(S.settings.import_at); meta.title = S.settings.import_msg || ''; }
  }
  function thisYm() { var d = new Date(); return d.getFullYear() + '.' + ('0' + (d.getMonth() + 1)).slice(-2); }
  async function drawKpis() {
    var v = await Promise.all([countOf({ tier: 'seller' }), countOf({ tier: 'seller', status: '거래중' }), countOf({ tier: 'influencer' }),
      demo() ? Promise.resolve(DEMO.rows.filter(function (m) { return m.last_deal === thisYm(); }).length)
        : O.sb.from('cat_sellers_master').select('id', { count: 'exact', head: true }).is('deleted_at', null).eq('tier', 'seller').eq('last_deal', thisYm()).then(function (r) { return r.count || 0; })]);
    var box = $('#slKpis'); if (!box) return;
    box.innerHTML = kpi('우리 셀러', num(v[0]), '명', '시트 · 신청 · 링크 · 직접 등록') + kpi('거래중', num(v[1]), '명', '상태가 거래중인 셀러') +
      kpi('인플루언서 명단', num(v[2]), '명', '인플루언서 리스트 · 공구 수집 · 시딩') + kpi('이번 달 공구', num(v[3]), '명', (new Date().getMonth() + 1) + '월에 공구를 연 우리 셀러');
  }
  async function drawSellers() {
    var box = $('#slBody'); if (!box) return;
    var res = await fetchPage(SL.f, SL.page);
    SL.rows = res.rows; SL.total = res.total;
    if (!$('#slBody')) return;
    if (!res.total) { box.innerHTML = '<div class="empty"><b>찾는 셀러가 없어요</b>거름 조건을 바꾸거나 [셀러 등록]으로 추가해 보세요</div>'; return; }
    // 12-10 사장님 "셀러 표 정리": 출처 칸 뺌(거름 칸에만) · 이 쪽에 아무도 안 적힌 담당자 · 마지막 연락 칸은 숨김
    SL.cols = { mgr: res.rows.some(function (m) { return m.manager; }), last: res.rows.some(function (m) { return m.last_contact_at; }) };
    box.innerHTML = '<div class="tbl-wrap"><table class="tbl stackable m-sellers-tbl"><thead><tr><th>셀러</th><th class="r">팔로워</th><th>분야 · 특징</th>' + (SL.cols.mgr ? '<th>담당자</th>' : '') + '<th>연락처</th><th>상태</th>' + (SL.cols.last ? '<th>마지막 연락</th>' : '') + '<th class="r">관리</th></tr></thead><tbody>' +
      res.rows.map(sellerRow).join('') + '</tbody></table></div>' + pager(SL.page, res.total);
  }
  function sellerRow(m) {
    return '<tr data-id="' + esc(m.id) + '">' +
      '<td class="first"><div class="m-sellers-who">' + avatar(m) + '<div class="stack"><b>' + esc(m.name || m.ig || '(이름 없음)') + (m.link_id ? ' <span class="badge ok" title="카탈로그 링크를 받은 사람">링크</span>' : '') + '</b><small>' + (m.ig ? igLink(m.ig) : '<span class="muted">인스타 없음</span>') + '</small>' +
      (m.deals ? '<small class="muted">공구 ' + m.deals + '회' + (m.last_deal ? ' · 마지막 ' + esc(m.last_deal) : '') + '</small>' : '') + '</div></div></td>' +
      '<td data-l="팔로워" class="r num">' + short(m.followers) + '</td>' +
      '<td data-l="분야">' + (m.fields && m.fields.length ? fieldBadges(m) : m.cat && m.cat !== '기타' ? esc(m.cat) : '<span class="muted">–</span>') + (m.traits ? '<div class="m-sellers-tr">' + esc(m.traits) + '</div>' : '') + '</td>' +
      (SL.cols && SL.cols.mgr ? '<td data-l="담당자">' + (m.manager ? esc(m.manager) : '<span class="muted">–</span>') + '</td>' : '') +
      '<td data-l="연락처" class="small">' + ([m.contact_name, m.phone ? maskPhone(m.phone) : '', m.email].filter(Boolean).map(esc).join('<br>') || '<span class="muted">–</span>') + '</td>' +
      '<td data-l="상태"><select class="input m-sellers-st st-' + esc(ST_CLS[m.status] || 'none') + '" data-status aria-label="상태">' + opts(STATUS, m.status) + '</select></td>' +
      (SL.cols && SL.cols.last ? '<td data-l="마지막 연락" class="nowrap">' + fmt.ago(m.last_contact_at) + '</td>' : '') +
      '<td data-l="" class="r"><div class="acts m-sellers-ico">' +
      '<button class="btn sm" type="button" data-act="edit" title="수정 (전화번호 전체 · 메모)" aria-label="수정">' + icon('edit') + '</button>' +
      '<button class="btn sm" type="button" data-act="link" title="카탈로그 링크 만들기" aria-label="링크">' + icon('link') + '</button>' +
      '<button class="btn sm" type="button" data-act="copy" title="이름 · 인스타 · 연락처 복사" aria-label="복사">' + icon('copy') + '</button>' +
      '<button class="btn sm bad" type="button" data-act="del" title="삭제" aria-label="삭제">' + icon('trash') + '</button></div></td></tr>';
  }
  // 목록에선 가운데 네 자리를 가림 (옆 사람 화면 넘겨보기 막기) — 전체 번호는 [수정] · [복사]
  function maskPhone(p) { var d = String(p).replace(/\D/g, ''); return d.length >= 10 ? d.slice(0, 3) + '-****-' + d.slice(-4) : p; }
  function pager(page, total) {
    var last = Math.max(0, Math.ceil(total / PAGE) - 1);
    return '<div class="tbl-foot"><span>' + num(total) + '명 중 ' + num(page * PAGE + 1) + '–' + num(Math.min(total, page * PAGE + PAGE)) + '</span><span style="flex:1"></span>' +
      '<button class="btn sm" type="button" data-page="' + (page - 1) + '"' + (page <= 0 ? ' disabled' : '') + '>이전</button>' +
      '<span class="num">' + (page + 1) + ' / ' + (last + 1) + '</span>' +
      '<button class="btn sm" type="button" data-page="' + (page + 1) + '"' + (page >= last ? ' disabled' : '') + '>다음</button></div>';
  }
  function rowById(id) { return SL.rows.find(function (x) { return x.id === id; }) || DEMO.rows.find(function (x) { return x.id === id; }); }
  async function onSellersClick(e) {
    var c = e.target.closest('[data-chips] .chip');
    if (c) { SL.f[c.parentNode.dataset.chips] = c.dataset.v; SL.page = 0; $$('.chip', c.parentNode).forEach(function (x) { x.classList.toggle('on', x === c); }); drawSellers(); return; }
    var pg = e.target.closest('[data-page]'); if (pg && !pg.disabled) { SL.page = +pg.dataset.page; drawSellers(); window.scrollTo(0, 0); return; }
    var b = e.target.closest('[data-act]'); if (!b) return;
    var act = b.dataset.act, tr = b.closest('tr'), m = tr ? rowById(tr.dataset.id) : null;
    if (act === 'new') return editSeller(null);
    if (act === 'csv') return exportCsv(b);
    if (act === 'pull') {
      if (demo()) return demoNote();
      b.disabled = true; var r = await O.sb.rpc('cat_sm_pull_site'); b.disabled = false;
      if (!fail(r, '합치지 못했어요')) { O.toast('사이트 신청 · 링크 ' + (r.data || 0) + '줄을 명단에 합쳤어요'); drawSellers(); drawKpis(); }
      return;
    }
    if (!m) return;
    if (act === 'edit') return editSeller(m);
    if (act === 'link') return makeLink(m);
    if (act === 'copy') {
      var t = [m.name, m.ig ? '@' + m.ig : '', m.ig ? 'https://www.instagram.com/' + m.ig + '/' : '', m.phone, m.email].filter(Boolean).join(' · ');
      O.toast(await copyText(t) ? '복사했어요' : '복사하지 못했어요', false); return;
    }
    if (act === 'del') {
      if (!(await O.confirm('이 셀러를 지울까요?', (m.name || '@' + m.ig) + ' — 명단에서 빠지고 수집기가 다시 넣지 않아요. 이력은 남아요.', '삭제'))) return;
      if (demo()) { m.deleted_at = new Date().toISOString(); demoNote(); drawSellers(); return; }
      var d = await O.sb.from('cat_sellers_master').update({ deleted_at: new Date().toISOString(), updated_by: '관리자' }).eq('id', m.id);
      if (!fail(d, '지우지 못했어요')) { O.toast('지웠어요'); drawSellers(); drawKpis(); }
    }
  }
  async function setStatus(id, st) {
    var m = rowById(id); if (!m) return;
    if (demo()) { m.status = st; demoNote(); drawSellers(); return; }
    var r = await O.sb.from('cat_sellers_master').update({ status: st, updated_by: '관리자' }).eq('id', id);
    if (!fail(r, '상태를 바꾸지 못했어요')) { m.status = st; O.toast('상태: ' + st); drawSellers(); }
  }
  async function exportCsv(b, f, file) {
    var old = b.innerHTML; b.disabled = true;
    var rows = await fetchAll(f || SL.f, function (n) { b.textContent = n + '명 받는 중…'; });
    b.disabled = false; b.innerHTML = old;
    var head = ['이름', '인스타 아이디', '인스타 주소', '팔로워', '참여율(%)', '분야', '특징', '카테고리', '출처', '구분', '상태', '담당자', '실명 · 담당', '연락처', '이메일', '공구 횟수', '마지막 공구', '마지막 연락', '메모', '유튜브', '등록일'];
    O.csv([head].concat(rows.map(function (m) {
      return [m.name, m.ig, m.ig ? 'https://www.instagram.com/' + m.ig + '/' : '', m.followers, m.er, (m.fields || []).join(' · '), m.traits, m.cat, (m.sources || []).join(' / '), m.tier === 'seller' ? '셀러' : '인플루언서',
        m.status, m.manager, m.contact_name, m.phone, m.email, m.deals, m.last_deal, m.last_contact_at ? fmt.date(m.last_contact_at) : '', m.memo, m.youtube, fmt.date(m.created_at)];
    })), (file || '셀러명단_') + new Date().toISOString().slice(0, 10) + '.csv');
  }

  function sellerForm(m) {
    m = m || {};
    return '<form class="m-sellers-form" onsubmit="return false">' +
      '<div class="row2"><div class="field"><label>셀러명 · 활동명<span class="req">*</span></label><input class="input" name="name" maxlength="100" value="' + esc(m.name || '') + '"></div>' +
      '<div class="field"><label>인스타 아이디 또는 주소</label><input class="input" name="ig" maxlength="200" placeholder="예: @abc 또는 instagram.com/abc" value="' + esc(m.ig || '') + '"></div></div>' +
      '<div class="row3"><div class="field"><label>플랫폼</label><select class="input" name="platform">' + opts(PLATS.concat([['etc', '기타']]), m.platform || 'instagram') + '</select></div>' +
      '<div class="field"><label>팔로워</label><input class="input" name="followers" type="number" min="0" value="' + esc(m.followers == null ? '' : m.followers) + '"></div>' +
      '<div class="field"><label>카테고리</label><select class="input" name="category"><option value="">' + esc(m.category_auto ? '자동: ' + m.category_auto : '고르기') + '</option>' + opts(CATS, m.category || '') + '</select></div></div>' +
      '<div class="row3"><div class="field"><label>상태</label><select class="input" name="status">' + opts(STATUS, m.status || '대기') + '</select></div>' +
      '<div class="field"><label>우리 담당자</label><input class="input" name="manager" maxlength="50" value="' + esc(m.manager || '') + '"></div>' +
      '<div class="field"><label>구분</label><select class="input" name="tier">' + opts([['seller', '우리 셀러'], ['influencer', '인플루언서']], m.tier || 'seller') + '</select></div></div>' +
      '<div class="row3"><div class="field"><label>실명 · 연락 담당</label><input class="input" name="contact_name" maxlength="50" value="' + esc(m.contact_name || '') + '"></div>' +
      '<div class="field"><label>연락처</label><input class="input" name="phone" maxlength="50" inputmode="tel" value="' + esc(m.phone || '') + '"></div>' +
      '<div class="field"><label>이메일</label><input class="input" name="email" maxlength="120" value="' + esc(m.email || '') + '"></div></div>' +
      '<div class="field"><label>메모</label><textarea class="input" name="memo" maxlength="1000">' + esc(m.memo || '') + '</textarea></div>' +
      (m.id ? '<div class="m-sellers-hist"><h4>이력</h4><div data-hist class="muted small">불러오는 중…</div></div>' : '') +
      '<div class="gate-err" data-err hidden></div></form>';
  }
  function igFrom(v) {
    v = String(v || '').trim(); if (!v) return null;
    var mm = v.match(/instagram\.com\/([A-Za-z0-9_.]+)/i); if (mm) v = mm[1];
    v = v.replace(/^@/, '').replace(/\/.*$/, '').toLowerCase();
    return /^[a-z0-9_.]{1,30}$/.test(v) ? v : '';
  }
  function editSeller(m) {
    var wrap = document.createElement('div'); wrap.innerHTML = sellerForm(m);
    var close = O.modal({
      title: m ? '셀러 수정' : '셀러 등록', wide: true, body: wrap,
      actions: [{ label: '취소' }, {
        label: m ? '저장' : '등록', primary: true, onClick: async function (cl) {
          var f = $('form', wrap), g = function (n) { return f.elements[n].value.trim(); }, err = $('[data-err]', wrap);
          var ig = igFrom(g('ig'));
          if (!g('name') && !ig) { err.hidden = false; err.textContent = '셀러명이나 인스타 아이디 중 하나는 적어 주세요'; return; }
          if (ig === '') { err.hidden = false; err.textContent = '인스타 아이디 모양이 아니에요 (영문 · 숫자 · _ · . 만)'; return; }
          var row = {
            name: g('name') || null, ig: ig, platform: g('platform'), followers: g('followers') === '' ? null : +g('followers'), category: g('category') || null,
            status: g('status'), manager: g('manager') || null, tier: g('tier'), contact_name: g('contact_name') || null, phone: g('phone') || null, email: g('email') || null,
            memo: g('memo') || null, updated_by: '관리자'
          };
          if (demo()) { if (m) Object.assign(m, row, { cat: row.category || m.category_auto || '기타' }); else DEMO.rows.unshift(Object.assign({ id: 'demo-' + Date.now(), sources: ['직접 등록'], cat: row.category || '기타', created_at: new Date().toISOString() }, row)); demoNote(); cl(); drawSellers(); return; }
          var r;
          if (m) r = await O.sb.from('cat_sellers_master').update(row).eq('id', m.id);
          else {
            row.key = ig ? 'ig:' + ig : 'nm:' + row.name.replace(/\s/g, '').toLowerCase();
            row.sources = ['직접 등록'];
            var ex = await O.sb.from('cat_sellers_master').select('id,deleted_at,name').eq('key', row.key).maybeSingle();
            if (ex.data && !ex.data.deleted_at) { err.hidden = false; err.textContent = '이미 명단에 있어요: ' + (ex.data.name || row.key) + ' — 검색해서 수정해 주세요'; return; }
            r = ex.data ? await O.sb.from('cat_sellers_master').update(Object.assign({}, row, { deleted_at: null })).eq('id', ex.data.id) : await O.sb.from('cat_sellers_master').insert(row);
          }
          if (r.error) { err.hidden = false; err.textContent = '저장하지 못했어요: ' + (r.error.code === '23505' ? '같은 인스타 아이디가 이미 있어요' : r.error.message); return; }
          O.toast(m ? '저장했어요' : '등록했어요'); cl(); drawSellers(); drawKpis();
        }
      }]
    });
    if (m && m.id) loadHist(m.id, $('[data-hist]', wrap));
    return close;
  }
  async function loadHist(id, box) {
    if (!box) return;
    if (demo()) { box.textContent = '예시 데이터에는 이력이 없어요'; return; }
    var r = await O.sb.from('cat_sellers_master_log').select('*').eq('seller_id', id).order('at', { ascending: false }).limit(30);
    if (r.error) { box.textContent = '이력을 불러오지 못했어요'; return; }
    box.innerHTML = (r.data || []).map(function (h) {
      var ch = Object.keys(h.changes || {}).map(function (k) {
        var v = h.changes[k]; if (Array.isArray(v)) return esc(k) + ': ' + esc(JSON.stringify(v[0])) + ' → ' + esc(JSON.stringify(v[1]));
        return esc(k) + ': ' + esc(typeof v === 'string' ? v : JSON.stringify(v));
      }).join(' · ');
      return '<div class="m-sellers-hrow"><span class="num">' + esc(fmt.date(h.at)) + ' ' + esc(new Date(h.at).toTimeString().slice(0, 5)) + '</span><b>' + esc(h.action) + '</b><span>' + esc(h.by || '') + '</span><span class="m-sellers-ch">' + ch + '</span></div>';
    }).join('') || '이력이 없어요';
  }
  async function makeLink(m) {
    if (demo()) return demoNote();
    var r = await O.sb.rpc('cat_sm_make_link', { p_seller: m.id });
    if (fail(r, '링크를 만들지 못했어요')) return;
    var url = SITE + '/c/?t=' + encodeURIComponent(r.data);
    m.link_id = m.link_id || 'new';
    O.modal({
      title: '카탈로그 링크', body: '<p class="muted" style="margin:0 0 10px">' + esc(m.name || '@' + m.ig) + ' 전용 링크예요. [링크 관리]에서 방문 · 제안서를 볼 수 있어요.</p><div class="urlbox"><input class="input" readonly value="' + esc(url) + '"></div>',
      actions: [{ label: '링크 관리로', onClick: function (cl) { cl(); O.go('links'); } }, { label: '복사', primary: true, onClick: async function (cl) { O.toast(await copyText(url) ? '링크를 복사했어요' : '복사하지 못했어요'); cl(); } }]
    });
    drawSellers();
  }

  O.register({ id: 'sellers', group: 'seller', order: 10, title: '셀러', icon: 'users', routes: ['sellers'], render: renderSellers });

  /* ================= 2) 인플루언서 리스트 · 그룹 =================
     12-10 사장님 "인플루언서 찾기 말고 그냥 인플루언서 리스트 대량으로 다 보이게 · 분석해서 리빙, 육아, 음식, 건기식 이런식으로 특징"
     → 모아 둔 사람 전체를 한 표에 200명씩(더 보기로 계속 붙음), 분야 꼬리표 칩(사람 수) · 특징 한 줄 칸 */
  var IF_SIZE = 200;
  // 12-10 사장님 "와이어디처럼 인플루언서 리스트" — 왼쪽 거름판(분야 여러 개 · 팔로워 · 참여율 · 성별 · 공구 경험) + 오른쪽 한 줄 프로필(숫자 칸 · 바로 담기)
  var IF = { f: { fields: [], band: '', er: '', gender: '', gonggu: '', tier: '', plat: '', sort: 'reco', text: '' }, page: 0, rows: [], total: 0, view: 'list', sel: {}, counts: null };
  try { IF.view = localStorage.getItem('m-sellers-view3') || 'list'; } catch (e) { IF.view = 'list'; }
  var AV_BG = ['#e8f3ec', '#f3ecdf', '#fdeaf0', '#fff1e0', '#e7f1fb', '#efeafb', '#e6f6f6', '#f1f1f1'];

  async function loadFieldCounts() {
    if (demo()) {
      var c = {}; DEMO.rows.forEach(function (m) { if (!IF.f.tier || m.tier === IF.f.tier) (m.fields || []).forEach(function (f) { c[f] = (c[f] || 0) + 1; }); });
      IF.counts = c; return;
    }
    var r = await O.sb.rpc('cat_sm_field_counts', { p_tier: IF.f.tier || null });
    if (r.error) { console.warn('[인플루언서 분야 수]', r.error); IF.counts = null; return; }
    var o = {}; (r.data || []).forEach(function (x) { o[x.field] = Number(x.n) || 0; }); IF.counts = o;
  }
  function fieldBoxes() {
    var c = IF.counts || {};
    return FIELDS.map(function (f) {
      var on = IF.f.fields.indexOf(f) >= 0, n = c[f] || 0;
      if (IF.counts && !n && !on) return '';
      return '<label class="m-sellers-fbox' + (on ? ' on' : '') + '"><input type="checkbox" data-fld="' + esc(f) + '"' + (on ? ' checked' : '') + '><span class="dot f-' + ((FIELDS.indexOf(f) % 8) + 8) % 8 + '"></span>' + esc(f) + (IF.counts ? '<em class="num">' + num(n) + '</em>' : '') + '</label>';
    }).join('');
  }
  async function drawFieldBoxes() {
    await loadFieldCounts();
    var box = $('#ifFields'); if (box) box.innerHTML = fieldBoxes();
  }
  function sideHtml() {
    return '<div class="m-sellers-sgrp"><div class="m-sellers-sh">분야 <small>여러 개 고르면 하나라도 맞는 사람</small></div><div class="m-sellers-fboxes" id="ifFields">' + fieldBoxes() + '</div></div>' +
      '<div class="m-sellers-sgrp"><div class="m-sellers-sh">팔로워</div>' + chips('band', BANDS, IF.f.band) + '</div>' +
      '<div class="m-sellers-sgrp"><div class="m-sellers-sh">참여율</div>' + chips('er', [['', '전체'], ['1', '1% 이상'], ['2', '2% 이상'], ['4', '4% 이상']], IF.f.er) + '</div>' +
      '<div class="m-sellers-sgrp"><div class="m-sellers-sh">성별</div>' + chips('gender', [['', '전체'], ['여성', '여성'], ['남성', '남성']], IF.f.gender) + '</div>' +
      '<div class="m-sellers-sgrp"><div class="m-sellers-sh">공구 경험</div>' + chips('gonggu', [['', '전체'], ['y', '공구 해 본 사람']], IF.f.gonggu) + '</div>' +
      '<div class="m-sellers-sgrp"><div class="m-sellers-sh">구분 · 플랫폼</div><div class="m-sellers-sel">' +
      '<select class="input" data-f="tier">' + opts([['', '셀러 + 인플루언서'], ['influencer', '인플루언서만'], ['seller', '우리 셀러만']], IF.f.tier) + '</select>' +
      '<select class="input" data-f="plat">' + opts([['', '모든 플랫폼']].concat(PLATS), IF.f.plat) + '</select></div></div>' +
      '<button class="btn sm ghost" type="button" data-act="ifreset" style="width:100%">조건 모두 풀기</button>';
  }
  function filterCount() { var f = IF.f; return f.fields.length + [f.band, f.er, f.gender, f.gonggu, f.tier, f.plat].filter(Boolean).length; }

  async function renderFind(el, p) {
    await ready();
    var tab = p.query.tab === 'groups' ? 'groups' : 'find';
    if (p.path[1]) return renderGroup(el, p.path[1]);
    el.innerHTML = '<div class="head"><div><h1>인플루언서 리스트</h1><p>모아 둔 인플루언서 전체 — 오푸스가 소개 글을 읽고 분야 꼬리표와 특징을 붙여요. 마음에 드는 분을 그룹에 담아 협업 제안을 보내요</p></div>' +
      '<div class="acts"><button class="btn" type="button" data-act="ifcsv"><i data-i="down"></i>엑셀(CSV)</button><button class="btn" type="button" data-act="newgroup"><i data-i="plus"></i>새 그룹</button></div></div>' +
      '<div class="tabs"><a class="tab' + (tab === 'find' ? ' on' : '') + '" href="#/influencers">리스트</a><a class="tab' + (tab === 'groups' ? ' on' : '') + '" href="#/influencers?tab=groups">그룹</a></div>' +
      '<div id="ifBody"></div>';
    el.onclick = onFindClick;
    el.onchange = function (e) {
      var fl = e.target.closest('[data-fld]');
      if (fl) { var v = fl.dataset.fld, i = IF.f.fields.indexOf(v); if (fl.checked && i < 0) IF.f.fields.push(v); if (!fl.checked && i >= 0) IF.f.fields.splice(i, 1); fl.parentNode.classList.toggle('on', fl.checked); drawFind(); return; }
      var s = e.target.closest('[data-f]'); if (s) { IF.f[s.dataset.f] = s.value; if (s.dataset.f === 'tier') drawFieldBoxes(); drawFind(); return; }
      var ck = e.target.closest('[data-ck]'); if (ck) { var id = ck.dataset.ck; if (ck.checked) IF.sel[id] = true; else delete IF.sel[id]; drawSelBar(); $$('[data-card="' + id + '"]').forEach(function (x) { x.classList.toggle('on', ck.checked); }); return; }
      var all = e.target.closest('[data-ckall]'); if (all) { IF.rows.forEach(function (m) { if (all.checked) IF.sel[m.id] = true; else delete IF.sel[m.id]; }); drawFindList(); drawSelBar(); }
    };
    if (tab === 'groups') { O.onSearch(null); drawGroups(); return; }
    O.onSearch(function (q) { IF.f.text = q; drawFind(); }, '이름 · @아이디 · 소개 글 · 특징 검색');
    $('#ifBody').innerHTML = '<div class="m-sellers-ifwrap">' +
      '<details class="card m-sellers-side" id="ifSide"' + (window.innerWidth > 760 ? ' open' : '') + '><summary>거름 조건 <span class="badge pri" id="ifFn"' + (filterCount() ? '' : ' hidden') + '>' + filterCount() + '</span></summary><div class="m-sellers-sbody">' + sideHtml() + '</div></details>' +
      '<section class="m-sellers-main"><div class="m-sellers-topbar"><b id="ifTotal">–</b>' +
      chips('sort', [['reco', '추천순'], ['followers', '팔로워 많은 순'], ['er', '참여율 높은 순'], ['deals', '공구 많은 순'], ['contact', '최근 연락 순']], IF.f.sort) +
      '<span style="flex:1"></span><div class="m-sellers-view"><button type="button" class="btn sm' + (IF.view === 'list' ? ' pri' : '') + '" data-view="list">리스트</button><button type="button" class="btn sm' + (IF.view === 'card' ? ' pri' : '') + '" data-view="card">카드</button></div></div>' +
      '<div id="ifList"><div class="card empty">불러오는 중…</div></div></section></div><div class="m-sellers-selbar" id="ifSel" hidden></div>';
    drawFieldBoxes();
    drawFind();
  }
  async function drawFind(more) {
    var page = more ? IF.page + 1 : 0;
    var res = await fetchPage(IF.f, page, IF_SIZE);
    IF.page = page; IF.total = res.total;
    IF.rows = more ? IF.rows.concat(res.rows) : res.rows;
    var t = $('#ifTotal'); if (t) t.textContent = '총 ' + num(res.total) + '명';
    var fn = $('#ifFn'); if (fn) { fn.hidden = !filterCount(); fn.textContent = filterCount(); }
    drawFindList(); drawSelBar();
  }
  function moreBar() {
    var left = IF.total - IF.rows.length;
    return '<div class="tbl-foot"><span>' + num(IF.total) + '명 중 ' + num(IF.rows.length) + '명 보는 중</span><span style="flex:1"></span>' +
      (left > 0 ? '<button class="btn sm pri" type="button" data-act="ifmore">' + num(Math.min(left, IF_SIZE)) + '명 더 보기</button>' : '<span class="muted small">끝까지 다 봤어요</span>') + '</div>';
  }
  function avatar(m) {
    IGC[m.id] = m;
    var f = (m.fields || [])[0], k = f ? ((FIELDS.indexOf(f) % 8) + 8) % 8 : 7;
    var letter = esc(((m.name || m.ig || '?').trim()[0] || '?').toUpperCase());
    if (m.ig_pic) return '<div class="m-sellers-av has-pic" data-igp="' + esc(m.id) + '" data-prof="' + esc(m.id) + '" style="background:' + AV_BG[k] + '"><img src="' + esc(m.ig_pic) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' + '<span>' + letter + '</span></div>';
    return '<div class="m-sellers-av" data-igp="' + esc(m.id) + '" data-prof="' + esc(m.id) + '" style="background:' + AV_BG[k] + '">' + letter + '</div>';
  }
  function meta(m) { return m.src_meta || {}; }
  function stat(v, l) { return '<span><b class="num">' + v + '</b><small>' + l + '</small></span>'; }
  function gonggu(m) { return m.deals ? m.deals + '회' : (m.fields || []).indexOf('공구') >= 0 ? '있음' : '–'; }
  function drawFindList() {
    var box = $('#ifList'); if (!box) return;
    if (!IF.total) { box.innerHTML = '<div class="card empty"><b>조건에 맞는 사람이 없어요</b>거름 조건을 넓혀 보세요</div>'; return; }
    var allOn = IF.rows.length && IF.rows.every(function (m) { return IF.sel[m.id]; });
    var head = '<div class="m-sellers-lhead"><label class="m-sellers-ck"><input type="checkbox" data-ckall' + (allOn ? ' checked' : '') + '> 보이는 사람 모두 고르기</label></div>';
    if (IF.view === 'list') {
      box.innerHTML = '<div class="card m-sellers-ilist">' + head + IF.rows.map(function (m) {
        var mm = meta(m);
        return '<div class="m-sellers-irow' + (IF.sel[m.id] ? ' on' : '') + '" data-card="' + esc(m.id) + '">' +
          '<input type="checkbox" data-ck="' + esc(m.id) + '"' + (IF.sel[m.id] ? ' checked' : '') + ' aria-label="고르기">' + avatar(m) +
          '<div class="m-sellers-iinfo"><div class="m-sellers-iname"><b data-igp="' + esc(m.id) + '" data-prof="' + esc(m.id) + '">' + esc(m.name || m.ig || '') + '</b>' + bmBtn(m.id) + (m.tier === 'seller' ? '<span class="badge ok">우리 셀러</span>' : '') + igCell(m) + '</div>' +
          '<div class="m-sellers-itags">' + fieldBadges(m, true) + '</div>' +
          '<p class="m-sellers-itr">' + (m.traits ? esc(m.traits) : m.bio ? '<span class="muted">' + esc(m.bio.slice(0, 60)) + '</span>' : '<span class="muted">소개 글 없음</span>') + '</p></div>' +
          '<div class="m-sellers-istats">' + stat(short(m.followers), '팔로워') + stat(mm.avg_like != null ? short(mm.avg_like) : '–', '평균 좋아요') + stat(fmt.pct(m.er), '참여율') + stat(mm.ad_pct != null ? mm.ad_pct + '%' : '–', '광고 비율') + stat(gonggu(m), '공구') + '</div>' +
          '<div class="m-sellers-iact"><button class="btn sm" type="button" data-act="ifone" data-id="' + esc(m.id) + '">' + icon('users') + '담기</button>' +
          (m.last_contact_at ? '<small class="muted">연락 ' + esc(fmt.ago(m.last_contact_at)) + '</small>' : '') + '</div></div>';
      }).join('') + moreBar() + '</div>';
      bmLoad(IF.rows);
      return;
    }
    box.innerHTML = '<div class="card m-sellers-cardwrap">' + head + '<div class="m-sellers-cards">' + IF.rows.map(function (m) {
      return '<label class="m-sellers-card' + (IF.sel[m.id] ? ' on' : '') + '" data-card="' + esc(m.id) + '"><input type="checkbox" data-ck="' + esc(m.id) + '"' + (IF.sel[m.id] ? ' checked' : '') + '>' +
        avatar(m) + '<div class="m-sellers-cn"><b data-igp="' + esc(m.id) + '" data-prof="' + esc(m.id) + '">' + esc(m.name || m.ig || '') + bmBtn(m.id) + '</b><small>' + igCell(m) + '</small></div>' +
        '<div class="m-sellers-cs"><span><b class="num">' + short(m.followers) + '</b>팔로워</span><span><b class="num">' + fmt.pct(m.er) + '</b>참여율</span><span><b class="num">' + gonggu(m) + '</b>공구</span></div>' +
        '<div class="m-sellers-ct">' + fieldBadges(m, true) + (m.tier === 'seller' ? '<span class="badge ok">우리 셀러</span>' : '') + '</div>' +
        (m.traits ? '<p class="m-sellers-bio m-sellers-trait">' + esc(m.traits) + '</p>' : m.bio ? '<p class="m-sellers-bio">' + esc(m.bio.slice(0, 80)) + '</p>' : '') + '</label>';
    }).join('') + '</div>' + moreBar() + '</div>';
    bmLoad(IF.rows);
  }
  function drawSelBar() {
    var bar = $('#ifSel'); if (!bar) return;
    var n = Object.keys(IF.sel).length;
    bar.hidden = !n;
    bar.innerHTML = '<b>' + n + '명 골랐어요</b><button class="btn sm ghost" type="button" data-act="selclear">고르기 풀기</button><span style="flex:1"></span><button class="btn pri" type="button" data-act="togroup">' + icon('users') + '그룹에 담기</button>';
  }
  async function onFindClick(e) {
    var c = e.target.closest('[data-chips] .chip');
    if (c) { IF.f[c.parentNode.dataset.chips] = c.dataset.v; IF.page = 0; $$('.chip', c.parentNode).forEach(function (x) { x.classList.toggle('on', x === c); }); drawFind(); return; }
    var v = e.target.closest('[data-view]');
    if (v) { IF.view = v.dataset.view; try { localStorage.setItem('m-sellers-view3', IF.view); } catch (er) { /* 저장 안 돼도 됨 */ } $$('[data-view]').forEach(function (x) { x.classList.toggle('pri', x === v); }); drawFindList(); return; }
    var b = e.target.closest('[data-act]'); if (!b) return;
    var act = b.dataset.act;
    if (act === 'ifone') return toGroup([b.dataset.id]);
    if (act === 'ifreset') { IF.f = { fields: [], band: '', er: '', gender: '', gonggu: '', tier: '', plat: '', sort: IF.f.sort, text: IF.f.text }; $('.m-sellers-sbody').innerHTML = sideHtml(); drawFieldBoxes(); drawFind(); return; }
    if (act === 'ifmore') { b.disabled = true; b.textContent = '불러오는 중…'; return drawFind(true); }
    if (act === 'ifcsv') return exportCsv(b, IF.f, '인플루언서리스트_');
    if (act === 'selclear') { IF.sel = {}; drawFindList(); drawSelBar(); return; }
    if (act === 'togroup') return toGroup(Object.keys(IF.sel));
    if (act === 'newgroup') return newGroup().then(function () { if ($('#ifGroups')) drawGroups(); });
    if (act === 'gdel') {
      var g = S.groups.find(function (x) { return x.id === b.dataset.id; }); if (!g) return;
      if (!(await O.confirm('그룹을 지울까요?', g.name + ' — 담긴 사람은 명단에 그대로 남아요. 보낸 제안 기록도 남아요.', '삭제'))) return;
      if (demo()) return demoNote();
      var r = await O.sb.from('cat_sm_groups').update({ deleted_at: new Date().toISOString() }).eq('id', g.id);
      if (!fail(r, '지우지 못했어요')) { O.toast('그룹을 지웠어요'); drawGroups(); }
    }
  }
  function groupFields(withSelect) {
    return (withSelect && S.groups.length ? '<div class="field"><label>담을 그룹</label><select class="input" name="gid"><option value="">＋ 새 그룹 만들기</option>' +
      S.groups.map(function (g) { return '<option value="' + esc(g.id) + '">' + esc(g.name) + ' (' + g.n + '/' + g.max_members + '명)</option>'; }).join('') + '</select></div>' : '') +
      '<div data-newg><div class="field"><label>새 그룹 이름<span class="req">*</span></label><input class="input" name="gname" maxlength="60" placeholder="새 그룹 이름 (예: 콤부차 제안 예정)"></div>' +
      '<div class="field"><label>그룹 최대 인원</label><input class="input" name="gmax" type="number" min="1" max="5000" value="100"></div></div>' +
      '<p class="muted small" style="margin:0">이미 그룹에 있는 사람은 건너뛰고, 최대 인원이 차면 나머지는 담지 않아요.</p><div class="gate-err" data-err hidden></div>';
  }
  async function createGroup(wrap) {
    var f = function (n) { var x = $('[name="' + n + '"]', wrap); return x ? x.value.trim() : ''; }, err = $('[data-err]', wrap);
    if (!f('gname')) { err.hidden = false; err.textContent = '그룹 이름을 적어 주세요'; return null; }
    var row = { name: f('gname'), max_members: Math.max(1, Math.min(5000, +f('gmax') || 100)) };
    if (demo()) { var g = Object.assign({ id: 'demo-g' + Date.now(), n: 0, created_at: new Date().toISOString() }, row); DEMO.groups.unshift(g); DEMO.members[g.id] = []; return g; }
    var r = await O.sb.from('cat_sm_groups').insert(row).select().single();
    if (r.error) { err.hidden = false; err.textContent = r.error.code === '23505' ? '같은 이름의 그룹이 있어요' : '그룹을 만들지 못했어요: ' + r.error.message; return null; }
    return r.data;
  }
  async function newGroup() {
    await loadGroups();
    var wrap = document.createElement('div'); wrap.innerHTML = groupFields(false);
    return new Promise(function (res) {
      O.modal({ title: '새 그룹', body: wrap, onClose: res, actions: [{ label: '취소' }, { label: '만들기', primary: true, onClick: async function (cl) { var g = await createGroup(wrap); if (g) { O.toast('그룹을 만들었어요: ' + g.name); cl(); } } }] });
    });
  }
  async function toGroup(ids) {
    if (!ids.length) return;
    await loadGroups();
    var wrap = document.createElement('div'); wrap.innerHTML = '<p style="margin:0 0 12px"><b>' + ids.length + '명</b>을 그룹에 담아요.</p>' + groupFields(true);
    var sel = $('[name="gid"]', wrap), ng = $('[data-newg]', wrap);
    if (sel) sel.onchange = function () { ng.hidden = !!sel.value; };
    O.modal({
      title: '그룹에 담기', body: wrap, actions: [{ label: '취소' }, {
        label: '담기', primary: true, onClick: async function (cl) {
          var gid = sel && sel.value, g = gid ? S.groups.find(function (x) { return x.id === gid; }) : await createGroup(wrap);
          if (!g) return;
          var res;
          if (demo()) {
            var list = DEMO.members[g.id] || (DEMO.members[g.id] = []), exist = 0, added = 0, full = 0;
            ids.forEach(function (id) { if (list.indexOf(id) >= 0) exist++; else if (list.length < g.max_members) { list.push(id); added++; } else full++; });
            res = { added: added, exist: exist, full: full }; demoNote();
          } else {
            var r = await O.sb.rpc('cat_sm_group_add', { p_group: g.id, p_ids: ids });
            if (fail(r, '담지 못했어요')) return;
            res = r.data;
          }
          O.toast(g.name + '에 ' + res.added + '명 담았어요' + (res.exist ? ' · 이미 있음 ' + res.exist : '') + (res.full ? ' · 인원 초과 ' + res.full : ''));
          IF.sel = {}; cl(); drawFindList(); drawSelBar();
        }
      }]
    });
  }
  async function drawGroups() {
    var box = $('#ifBody'); if (!box) return;
    box.innerHTML = '<div class="card" id="ifGroups"><div class="empty">불러오는 중…</div></div>';
    var gs = await loadGroups(); box = $('#ifGroups'); if (!box) return;
    if (!gs.length) { box.innerHTML = '<div class="empty"><b>아직 그룹이 없어요</b>[찾기]에서 사람을 체크한 뒤 [그룹에 담기]로 만들어요</div>'; return; }
    box.innerHTML = '<div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>그룹</th><th class="r">인원</th><th>만든 날</th><th class="r">관리</th></tr></thead><tbody>' + gs.map(function (g) {
      return '<tr><td class="first"><div class="stack"><b><a href="#/influencers/' + esc(g.id) + '">' + esc(g.name) + '</a></b>' + (g.memo ? '<small>' + esc(g.memo) + '</small>' : '') + '</div></td>' +
        '<td data-l="인원" class="r num">' + g.n + ' / ' + g.max_members + '명</td><td data-l="만든 날">' + fmt.date(g.created_at) + '</td>' +
        '<td data-l="" class="r"><div class="acts"><a class="btn sm" href="#/influencers/' + esc(g.id) + '">보기</a><a class="btn sm pri" href="#/offers?new=' + esc(g.id) + '">' + icon('send') + '제안 보내기</a>' +
        '<button class="btn sm bad" type="button" data-act="gdel" data-id="' + esc(g.id) + '" aria-label="삭제">' + icon('trash') + '</button></div></td></tr>';
    }).join('') + '</tbody></table></div>';
  }
  async function renderGroup(el, gid) {
    await loadGroups();
    var g = S.groups.find(function (x) { return x.id === gid; });
    O.onSearch(null);
    if (!g) { el.innerHTML = '<div class="card empty"><b>그룹이 없어요</b><a href="#/influencers?tab=groups">그룹 목록으로</a></div>'; return; }
    el.innerHTML = '<div class="head"><div><a class="back" href="#/influencers?tab=groups">' + icon('chev') + '그룹</a><h1>' + esc(g.name) + '</h1><p>' + g.n + ' / ' + g.max_members + '명</p></div>' +
      '<div class="acts"><a class="btn pri" href="#/offers?new=' + esc(g.id) + '">' + icon('send') + '이 그룹에 제안 보내기</a></div></div><div class="card" id="gmBody"><div class="empty">불러오는 중…</div></div>';
    var rows;
    if (demo()) rows = (DEMO.members[g.id] || []).map(function (id) { return DEMO.rows.find(function (m) { return m.id === id; }); }).filter(Boolean);
    else {
      var r = await O.sb.from('cat_sm_group_members').select('added_at, m:cat_sellers_master(' + COLS + ')').eq('group_id', g.id).order('added_at');
      if (fail(r, '그룹 사람을 불러오지 못했어요')) return;
      rows = (r.data || []).map(function (x) { return x.m; }).filter(Boolean);
    }
    var box = $('#gmBody'); if (!box) return;
    if (!rows.length) { box.innerHTML = '<div class="empty"><b>담긴 사람이 없어요</b><a href="#/influencers">인플루언서 리스트</a>에서 담아 보세요</div>'; return; }
    box.innerHTML = '<div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>이름</th><th class="r">팔로워</th><th>카테고리</th><th>상태</th><th>마지막 연락</th><th class="r"></th></tr></thead><tbody>' + rows.map(function (m) {
      return '<tr data-id="' + esc(m.id) + '"><td class="first"><div class="stack"><b>' + esc(m.name || m.ig || '') + '</b><small>' + igLink(m.ig) + '</small></div></td><td data-l="팔로워" class="r num">' + short(m.followers) + '</td>' +
        '<td data-l="카테고리">' + esc(m.cat) + '</td><td data-l="상태">' + stBadge(m.status) + '</td><td data-l="마지막 연락">' + fmt.ago(m.last_contact_at) + '</td>' +
        '<td data-l="" class="r"><button class="btn sm" type="button" data-rm>빼기</button></td></tr>';
    }).join('') + '</tbody></table></div>';
    box.onclick = async function (e) {
      var b = e.target.closest('[data-rm]'); if (!b) return;
      var id = b.closest('tr').dataset.id;
      if (demo()) { DEMO.members[g.id] = DEMO.members[g.id].filter(function (x) { return x !== id; }); demoNote(); renderGroup(el, gid); return; }
      var r = await O.sb.from('cat_sm_group_members').delete().eq('group_id', g.id).eq('seller_id', id);
      if (!fail(r, '빼지 못했어요')) { O.toast('그룹에서 뺐어요'); renderGroup(el, gid); }
    };
  }

  O.register({ id: 'influencers', group: 'seller', order: 20, title: '인플루언서 리스트', icon: 'search', routes: ['influencers'], render: renderFind });

  /* ================= 3) 협업 제안 (인스타 DM) ================= */
  var OF = { open: {} };
  async function loadOffers() {
    if (demo()) return { offers: DEMO.offers, dms: DEMO.dms };
    var a = await Promise.all([
      O.sb.from('cat_sm_offers').select('*').is('deleted_at', null).order('created_at', { ascending: false }).limit(100),
      O.sb.from('cat_sm_dm').select('id,offer_id,seller_id,ig,status,error,text,sent_at,reply_at,reply_text,created_at').order('id', { ascending: false }).limit(5000)
    ]);
    fail(a[0], '제안을 불러오지 못했어요'); fail(a[1], '발송 결과를 불러오지 못했어요');
    return { offers: a[0].data || [], dms: a[1].data || [] };
  }
  async function loadSettings() {
    if (demo()) return DEMO.settings;
    var r = await O.sb.from('cat_sm_settings').select('*').eq('id', 1).maybeSingle();
    S.settings = r.data || S.settings; return S.settings;
  }
  async function renderOffers(el, p) {
    await ready();
    O.onSearch(null);
    await loadGroups();
    if (p.query.new !== undefined) return renderNewOffer(el, p.query.new, p.query.edit);
    el.innerHTML = '<div class="head"><div><h1>협업 제안</h1><p>그룹을 골라 인스타 DM 제안을 보내고, 보낸 결과를 확인해요</p></div>' +
      '<div class="acts"><a class="btn pri" href="#/offers?new="><i data-i="plus"></i>새 제안</a></div></div>' +
      '<div class="kpis" id="ofKpis"></div><div class="card m-sellers-sender" id="ofSender"></div><div class="card" id="ofList"><div class="empty">불러오는 중…</div></div>';
    el.onclick = onOffersClick;
    drawOffers();
  }
  async function drawOffers() {
    var d = await loadOffers(), st = await loadSettings();
    OF.data = d;
    var c = { 대기: 0, 보냄: 0, 답장: 0, 실패: 0 };
    d.dms.forEach(function (x) { if (x.status === '보내는 중') c.대기++; else if (c[x.status] != null) c[x.status]++; });
    var k = $('#ofKpis'); if (!k) return;
    var sentAll = c.보냄 + c.답장;
    k.innerHTML = kpi('보낸 제안', d.offers.filter(function (o) { return o.status !== '초안'; }).length, '건', '초안 ' + d.offers.filter(function (o) { return o.status === '초안'; }).length + '건') +
      kpi('대기 중 DM', c.대기, '통', st.send_on ? '하루 ' + st.day_max + '통 · ' + st.gap_min + '분 간격' : '보내기 꺼짐 — 쌓아 두기만') +
      kpi('보낸 DM', sentAll, '통', '답장률 ' + (sentAll ? Math.round(c.답장 / sentAll * 100) : 0) + '%') + kpi('답장 · 실패', c.답장 + ' · ' + c.실패, '', '답장은 인스타에서 직접 이어 주세요');
    var beatOk = st.beat_at && Date.now() - new Date(st.beat_at) < 40 * 60e3;
    $('#ofSender').innerHTML = '<div class="m-sellers-sw"><button class="switch" type="button" data-act="sendsw" aria-checked="' + (st.send_on ? 'true' : 'false') + '" aria-label="실제로 보내기"></button>' +
      '<div><b>' + (st.send_on ? '보내기 켜짐 — 맥미니가 실제로 DM 을 보내요' : '보내기 꺼짐 — 대기열에만 쌓여요') + '</b><small class="muted">발송기 ' + (st.beat_at ? (beatOk ? '살아 있음 · ' : '⚠ 멈춤 · ') + fmt.ago(st.beat_at) : '아직 연결 전') +
      (st.sender_ig ? ' · 보내는 계정 @' + esc(st.sender_ig) : '') + (st.beat_msg ? ' · ' + esc(st.beat_msg) : '') + '</small></div></div>' +
      '<div class="m-sellers-lim"><label>하루 최대 <input class="input" type="number" min="0" max="200" data-set="day_max" value="' + st.day_max + '">통</label>' +
      '<label>간격 <input class="input" type="number" min="1" max="240" data-set="gap_min" value="' + st.gap_min + '">분</label>' +
      '<label title="다른 제안이라도 이 기간 안에 DM 을 받은 사람은 건너뜀">같은 사람 쉬는 기간 <input class="input" type="number" min="0" max="365" data-set="cooldown_days" value="' + st.cooldown_days + '">일</label>' +
      '<button class="btn sm" type="button" data-act="saveset">저장</button></div>';
    var box = $('#ofList');
    if (!d.offers.length) { box.innerHTML = '<div class="empty"><b>아직 제안이 없어요</b>[새 제안]에서 그룹과 문구를 정해 보세요</div>'; return; }
    box.innerHTML = '<div class="tbl-wrap"><table class="tbl stackable"><thead><tr><th>제안</th><th>그룹</th><th>상태</th><th class="r">대기</th><th class="r">보냄</th><th class="r">답장</th><th class="r">실패</th><th>보낸 날</th><th class="r">관리</th></tr></thead><tbody>' +
      d.offers.map(function (o) {
        var mine = d.dms.filter(function (x) { return x.offer_id === o.id; }), n = function (s) { return mine.filter(function (x) { return s.indexOf(x.status) >= 0; }).length; };
        var g = S.groups.find(function (x) { return x.id === o.group_id; });
        var tr = '<tr data-id="' + esc(o.id) + '" class="' + (OF.open[o.id] ? 'open' : '') + '"><td class="first"><div class="stack"><b><button class="m-sellers-tlink" type="button" data-act="toggle">' + esc(o.title) + '</button></b><small>' + esc(o.brand || '') + (o.link_mode === 'each' ? ' · 사람마다 링크' : o.link_mode === 'fixed' ? ' · 고정 링크' : '') + '</small></div></td>' +
          '<td data-l="그룹">' + esc(g ? g.name : '–') + '</td><td data-l="상태">' + offerBadge(o.status, o) + '</td>' +
          '<td data-l="대기" class="r num">' + n(['대기', '보내는 중']) + '</td><td data-l="보냄" class="r num">' + n(['보냄', '답장']) + '</td><td data-l="답장" class="r num">' + n(['답장']) + '</td><td data-l="실패" class="r num">' + n(['실패']) + '</td>' +
          '<td data-l="보낸 날">' + (o.send_at && (o.status === '초안' || isLater(o)) ? '<span class="nowrap">예약 ' + esc(atText(o.send_at)) + '</span>' : o.confirmed_at ? fmt.date(o.confirmed_at) : '–') + '</td><td data-l="" class="r"><div class="acts">' +
          (o.status !== '끝' && o.status !== '초안' && isLater(o) ? '<button class="btn sm" type="button" data-act="resched">예약 바꾸기</button><button class="btn sm" type="button" data-act="sendnow">지금 보내기</button>' : '') +
          (o.status === '초안' ? '<a class="btn sm pri" href="#/offers?new=' + esc(o.group_id || '') + '&edit=' + esc(o.id) + '">이어서 쓰기</a>' : '') +
          (o.status === '보내는 중' ? '<button class="btn sm" type="button" data-act="pause">멈춤</button>' : '') +
          (o.status === '멈춤' ? '<button class="btn sm" type="button" data-act="resume">다시 보내기</button><button class="btn sm" type="button" data-act="cancel">남은 대기 취소</button>' : '') +
          (o.status === '초안' ? '<button class="btn sm bad" type="button" data-act="odel" aria-label="삭제">' + icon('trash') + '</button>' : '') +
          '<button class="btn sm ghost" type="button" data-act="toggle">결과</button></div></td></tr>';
        if (OF.open[o.id]) tr += '<tr class="open"><td colspan="9" class="expand">' + dmTable(mine) + '</td></tr>';
        return tr;
      }).join('') + '</tbody></table></div>';
  }
  function offerBadge(s, o) {
    if (s === '보내는 중' && o && isLater(o)) return '<span class="badge warn">예약</span>';
    return '<span class="badge ' + ({ 초안: '', '보내는 중': 'pri', 멈춤: 'warn', 끝: 'ok' }[s] || '') + '">' + esc(s) + '</span>';
  }
  // 12-18 예약 발송 — send_at 이 지금보다 뒤면 발송기가 그 시각까지 안 꺼냄
  function isLater(o) { return !!(o && o.send_at && new Date(o.send_at) > Date.now()); }
  function atText(iso) { var d = new Date(iso), p2 = function (n) { return (n < 10 ? '0' : '') + n; }; return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function toLocalInput(iso) { var d = iso ? new Date(iso) : new Date(Date.now() + 3600e3), p2 = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function pickTime(title, iso, done) {
    var body = document.createElement('div');
    body.innerHTML = '<div class="field"><label>보낼 때</label><input class="input" type="datetime-local" data-at value="' + toLocalInput(iso) + '"></div><div class="gate-err" data-err hidden></div>';
    O.modal({ title: title, body: body, actions: [{ label: '닫기' }, { label: '예약 저장', primary: true, onClick: async function (cl) {
      var v = $('[data-at]', body).value, t = v ? new Date(v) : null, er = $('[data-err]', body);
      if (!t || isNaN(t) || t <= Date.now()) { er.hidden = false; er.textContent = '지금보다 뒤 시각을 골라 주세요'; return; }
      await done(t.toISOString()); cl();
    } }] });
  }
  function dmTable(list) {
    if (!list.length) return '<p class="muted small" style="margin:0">아직 대기열에 들어간 DM 이 없어요</p>';
    return '<table class="mini m-sellers-dm"><thead><tr><th>받는 사람</th><th>결과</th><th>보낸 때</th><th>내용 · 답장</th></tr></thead><tbody>' + list.map(function (x) {
      return '<tr><td>' + igLink(x.ig) + '</td><td><span class="badge ' + (DM_CLS[x.status] || '') + '">' + esc(x.status) + '</span></td><td class="nowrap">' + (x.sent_at ? fmt.ago(x.sent_at) : '–') + '</td>' +
        '<td class="small">' + (x.reply_text ? '<b>답장:</b> ' + esc(x.reply_text) + '<br>' : '') + (x.error ? '<span style="color:var(--bad)">' + esc(x.error) + '</span><br>' : '') + '<span class="muted">' + esc((x.text || '').slice(0, 120)) + '</span></td></tr>';
    }).join('') + '</tbody></table>';
  }
  async function onOffersClick(e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var act = b.dataset.act, tr = b.closest('tr'), id = tr && (tr.dataset.id || (tr.previousElementSibling && tr.previousElementSibling.dataset.id));
    var o = id && OF.data ? OF.data.offers.find(function (x) { return x.id === id; }) : null;
    if (act === 'toggle' && o) { OF.open[o.id] = !OF.open[o.id]; drawOffers(); return; }
    if (act === 'sendsw') {
      var on = b.getAttribute('aria-checked') !== 'true';
      if (on && !(await O.confirm('실제로 DM 을 보낼까요?', '켜면 맥미니가 대기열의 DM 을 인스타로 실제로 보내요 (하루 최대 · 간격 지킴). 같은 사람에게 같은 제안은 한 번만 나가요.', '보내기 켜기'))) return;
      return saveSettings({ send_on: on });
    }
    if (act === 'saveset') {
      var v = {}; $$('[data-set]').forEach(function (i) { v[i.dataset.set] = Math.max(0, +i.value || 0); });
      return saveSettings(v);
    }
    if (!o) return;
    if (act === 'resched') return pickTime('예약 바꾸기 — ' + o.title, o.send_at, function (at) { return patchOffer(o, { send_at: at }, '예약: ' + atText(at) + ' 부터 보내요'); });
    if (act === 'sendnow') {
      if (!(await O.confirm('지금 보낼까요?', '예약을 풀고 바로 대기열에서 하나씩 보내요 (하루 최대 · 간격은 그대로).', '지금 보내기'))) return;
      return patchOffer(o, { send_at: null }, '예약을 풀었어요 — 바로 보내기 시작해요');
    }
    if (act === 'pause' || act === 'resume') return patchOffer(o, { status: act === 'pause' ? '멈춤' : '보내는 중' }, act === 'pause' ? '멈췄어요 — 남은 DM 이 나가지 않아요' : '다시 보내요');
    if (act === 'cancel') {
      if (!(await O.confirm('남은 대기를 취소할까요?', '아직 안 나간 DM 을 모두 취소해요. 취소한 사람에게는 이 제안이 다시 가지 않아요.', '취소하기'))) return;
      if (demo()) return demoNote();
      var r = await O.sb.from('cat_sm_dm').update({ status: '취소' }).eq('offer_id', o.id).eq('status', '대기');
      if (!fail(r, '취소하지 못했어요')) await patchOffer(o, { status: '끝' }, '남은 대기를 취소했어요');
      return;
    }
    if (act === 'odel') {
      if (!(await O.confirm('초안을 지울까요?', o.title, '삭제'))) return;
      return patchOffer(o, { deleted_at: new Date().toISOString() }, '지웠어요');
    }
  }
  async function patchOffer(o, patch, msg) {
    if (demo()) { Object.assign(o, patch); demoNote(); drawOffers(); return; }
    var r = await O.sb.from('cat_sm_offers').update(patch).eq('id', o.id);
    if (!fail(r, '저장하지 못했어요')) { O.toast(msg); drawOffers(); }
  }
  async function saveSettings(v) {
    if (demo()) { Object.assign(DEMO.settings, v); demoNote(); drawOffers(); return; }
    var r = await O.sb.from('cat_sm_settings').update(v).eq('id', 1);
    if (!fail(r, '저장하지 못했어요')) { O.toast('발송 설정을 저장했어요'); drawOffers(); }
  }

  var TPL = '{이름}님 안녕하세요 🙂\n{브랜드} 공동구매 제안드리고 싶어 연락드렸어요.\n\n관심 있으시면 편하게 답장 주세요!';
  var DIRECT = '제안 직접 선택';   // 직접 고른 사람은 이 메모를 단 그룹으로 저장 (그룹 화면에서도 보임 · 다음 제안에 다시 씀)
  var RCP_COLS = 'id,ig,name,followers,tier,fields,category';
  // 받는 사람 한 줄 (12-10 사장님 "인플루언서 프로필 이렇게 깔끔하게" — 동그란 사진 · 이름 · @아이디 · 팔로워 · 분야 · 프로필 >)
  function rcpRow(m, removable) {
    var nm = m.name || m.ig || '', f = (m.fields && m.fields.length ? m.fields : (m.category ? [m.category] : [])).slice(0, 3).join('·');
    var av = m.avatar_url ? '<img src="' + esc(m.avatar_url) + '" alt="" loading="lazy">' : '<span>' + esc(nm.slice(0, 1)) + '</span>';
    return '<div class="m-sellers-rc" data-sid="' + esc(m.id) + '"><div class="m-sellers-rcav">' + av + '</div><div class="m-sellers-rcb"><b>' + esc(nm) + (m.tier === 'seller' ? ' <em>우리 셀러</em>' : '') + '</b>' +
      '<small>' + (m.ig ? '@' + esc(m.ig) : '인스타 없음') + '</small><small>' + (m.followers ? '팔로워 ' + short(m.followers) : '팔로워 –') + (f ? ' · ' + esc(f) : '') + '</small></div>' +
      (m.ig ? '<a class="m-sellers-rcgo" href="https://www.instagram.com/' + encodeURIComponent(m.ig) + '/" target="_blank" rel="noopener">프로필 ' + icon('chev') + '</a>' : '') +
      (removable ? '<button class="m-sellers-rcx" type="button" data-rm="' + esc(m.id) + '" aria-label="빼기">×</button>' : '') + '</div>';
  }
  function senderLine(st) {
    var ok = st.beat_at && Date.now() - new Date(st.beat_at) < 40 * 60e3 && st.sender_ig && /로그인 @/.test(st.beat_msg || '');
    return ok ? '<span class="badge ok">연결 정상</span> <b>@' + esc(st.sender_ig) + '</b> <span class="muted">· ' + fmt.ago(st.beat_at) + ' 확인' + (st.send_on ? '' : ' · 보내기 스위치 꺼짐 (협업 제안 첫 화면에서 켜요)') + '</span>'
      : '<span class="badge warn">확인 필요</span> <span>' + (st.beat_at ? '발송기 마지막 신호 ' + fmt.ago(st.beat_at) + (st.beat_msg ? ' · ' + esc(st.beat_msg) : '') : '발송기가 아직 연결되지 않았어요') + '</span>';
  }
  async function renderNewOffer(el, gid, editId) {
    var o = null;
    if (editId) {
      if (demo()) o = DEMO.offers.find(function (x) { return x.id === editId; });
      else { var r = await O.sb.from('cat_sm_offers').select('*').eq('id', editId).maybeSingle(); o = r.data; }
    }
    o = o || { title: '', group_id: gid || '', brand: '브라이트비드', template: TPL, link_mode: 'none', link_url: '', image_url: '' };
    var st = await loadSettings();
    var g0 = S.groups.find(function (x) { return x.id === o.group_id; });
    var NO = { mode: g0 && g0.memo === DIRECT ? 'direct' : 'group', picked: [], members: [], img: o.image_url || '', when: o.send_at ? 'later' : 'now' };
    var groups = S.groups.filter(function (g) { return g.memo !== DIRECT || g.id === o.group_id; });
    el.innerHTML = '<div class="head"><div><a class="back" href="#/offers">' + icon('chev') + '협업 제안</a><h1>' + (o.id ? '제안 이어서 쓰기' : '새 제안') + '</h1><p>받는 사람과 문구를 정하고 [미리보기]로 한 사람씩 확인한 뒤 [보내기]를 눌러야 대기열에 들어가요</p></div></div>' +
      '<div class="m-sellers-ofgrid"><div class="card m-sellers-of"><form onsubmit="return false">' +
      '<div class="field"><label>제안 이름<span class="req">*</span></label><input class="input" name="title" maxlength="80" placeholder="예: 12월 콤부차 공구 제안" value="' + esc(o.title) + '"></div>' +
      '<div class="field"><label>발송 계정</label><div class="m-sellers-sline" data-sender>' + senderLine(st) + '</div></div>' +
      '<div class="field"><label>받는 사람<span class="req">*</span></label><div class="seg m-sellers-mode"><button type="button" data-mode="group">그룹에서 고르기</button><button type="button" data-mode="direct">직접 선택</button></div>' +
      '<div data-gbox><select class="input" name="group_id"><option value="">그룹 고르기</option>' + groups.map(function (g) { return '<option value="' + esc(g.id) + '"' + (g.id === o.group_id ? ' selected' : '') + '>' + esc(g.name) + ' (' + g.n + '명)</option>'; }).join('') + '</select>' +
      '<small class="muted">그룹은 인플루언서 리스트에서 사람을 체크한 뒤 [그룹에 담기]로 만들어요</small></div>' +
      '<div data-dbox hidden><div class="m-sellers-dsearch"><input class="input" data-q placeholder="이름 · 인스타 아이디로 찾아 더하기" autocomplete="off"><div class="m-sellers-dres" data-res hidden></div></div></div></div>' +
      '<div class="row2"><div class="field"><label>브랜드 ({브랜드} 자리)</label><input class="input" name="brand" maxlength="40" value="' + esc(o.brand || '') + '"></div>' +
      '<div class="field"><label>링크 ({링크} 자리)</label><select class="input" name="link_mode">' + opts([['none', '링크 없음'], ['each', '사람마다 전용 카탈로그 링크 (방문 추적)'], ['fixed', '모두 같은 링크']], o.link_mode) + '</select></div></div>' +
      '<div class="field" data-fixed' + (o.link_mode === 'fixed' ? '' : ' hidden') + '><label>링크 주소</label><input class="input" name="link_url" maxlength="300" placeholder="https://" value="' + esc(o.link_url || '') + '"></div>' +
      '<div class="field"><label>보내는 때</label><div class="seg m-sellers-mode"><button type="button" data-when="now">바로 보내기</button><button type="button" data-when="later">예약 보내기</button></div>' +
      '<div data-atbox hidden><input class="input" type="datetime-local" name="send_at" value="' + toLocalInput(o.send_at) + '"><small class="muted">이 시각부터 하루 최대 · 간격을 지켜 하나씩 나가요. 그 전에는 대기열에만 있어요</small></div></div>' +
      '<div class="field"><label>DM 에 붙일 사진 1장 <small class="muted">글을 보낸 뒤 같은 대화방에 사진이 가요</small></label><div class="m-sellers-img" data-img></div></div>' +
      '<div class="field"><label>문구 틀<span class="cnt" data-cnt>0/1500</span></label><div class="chips m-sellers-ins">' + ['{이름}', '{아이디}', '{브랜드}', '{링크}'].map(function (t) { return '<button type="button" class="chip" data-ins="' + t + '">' + t + '</button>'; }).join('') + '</div>' +
      '<textarea class="input m-sellers-tpl" name="template" maxlength="1500">' + esc(o.template) + '</textarea></div>' +
      '<div class="notice">같은 사람에게 같은 제안 · 같은 문구 틀은 한 번만 가요. 보류 · 거래종료 셀러, 쉬는 기간 안에 다른 제안을 받은 사람, 이미 답장한 사람은 저절로 빠져요.</div>' +
      '<div class="gate-err" data-err hidden></div>' +
      '<div class="m-sellers-ofacts"><button class="btn" type="button" data-act="draft">초안 저장</button><button class="btn pri" type="button" data-act="preview">' + icon('eye') + '미리보기</button></div></form></div>' +
      '<aside class="card m-sellers-rcp"><div class="m-sellers-rcph"><b>받는 사람 <span class="num" data-rn>0</span>명</b><small class="muted" data-rhint></small></div><div class="m-sellers-rcpl" data-rl></div></aside></div>';
    var f = $('form', el), cnt = $('[data-cnt]', el), ta = f.elements.template, rl = $('[data-rl]', el);
    var upd = function () { cnt.textContent = ta.value.length + '/1500'; ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + 4) + 'px'; }; upd(); ta.oninput = upd;
    f.elements.link_mode.onchange = function () { $('[data-fixed]', el).hidden = this.value !== 'fixed'; };
    function drawImg() {
      $('[data-img]', el).innerHTML = (NO.img ? '<div class="m-sellers-imgp"><img src="' + esc(NO.img) + '" alt=""><button type="button" class="m-sellers-rcx" data-imgdel aria-label="사진 빼기">×</button></div>' : '') +
        '<label class="m-sellers-imgadd">' + icon('plus') + '<span>파일 올리기</span><input type="file" accept="image/jpeg,image/png,image/webp" data-imgfile hidden></label>' +
        '<button type="button" class="m-sellers-imgadd" data-imgpick>' + icon('box') + '<span>상품 사진에서</span></button>';
    }
    function drawRcp() {
      var list = NO.mode === 'direct' ? NO.picked : NO.members;
      $('[data-rn]', el).textContent = list.length.toLocaleString();
      $('[data-rhint]', el).textContent = NO.mode === 'direct' ? '왼쪽에서 찾아 더하고 × 로 빼요' : (f.elements.group_id.value ? '고른 그룹의 사람들' : '');
      rl.innerHTML = list.length ? list.slice(0, 600).map(function (m) { return rcpRow(m, NO.mode === 'direct'); }).join('') + (list.length > 600 ? '<p class="muted small">… 그 밖 ' + (list.length - 600) + '명</p>' : '')
        : '<div class="empty">' + (NO.mode === 'direct' ? '왼쪽 검색칸에서 사람을 찾아 더해 주세요' : '그룹을 고르면 받는 사람이 여기 떠요') + '</div>';
    }
    async function loadMembers(id) {
      if (!id) return [];
      if (demo()) return (DEMO.members[id] || []).map(function (sid) { return DEMO.rows.find(function (x) { return x.id === sid; }); }).filter(Boolean);
      var r = await O.sb.from('cat_sm_group_members').select('added_at, cat_sellers_master(' + RCP_COLS + ',deleted_at)').eq('group_id', id).order('added_at').limit(5000);
      if (fail(r, '그룹 사람을 불러오지 못했어요')) return [];
      return (r.data || []).map(function (x) { return x.cat_sellers_master; }).filter(function (m) { return m && !m.deleted_at; });
    }
    function setWhen(w) {
      NO.when = w;
      $$('[data-when]', el).forEach(function (b) { b.classList.toggle('on', b.dataset.when === w); });
      $('[data-atbox]', el).hidden = w !== 'later';
    }
    setWhen(NO.when);
    function setMode(m) {
      NO.mode = m;
      $$('[data-mode]', el).forEach(function (b) { b.classList.toggle('on', b.dataset.mode === m); });
      $('[data-gbox]', el).hidden = m !== 'group'; $('[data-dbox]', el).hidden = m !== 'direct';
      drawRcp();
    }
    f.elements.group_id.onchange = async function () { NO.members = await loadMembers(this.value); drawRcp(); };
    var qt = null, q = $('[data-q]', el), res = $('[data-res]', el);
    q.oninput = function () {
      clearTimeout(qt); var v = q.value.trim().replace(/[%,()*\\]/g, '');
      if (v.length < 1) { res.hidden = true; return; }
      qt = setTimeout(async function () {
        var rows = [];
        if (demo()) rows = DEMO.rows.filter(function (x) { return (x.ig + ' ' + x.name).toLowerCase().indexOf(v.toLowerCase()) >= 0; }).slice(0, 20);
        else { var r = await O.sb.from('cat_sellers_master').select(RCP_COLS).is('deleted_at', null).or('ig.ilike.%' + v + '%,name.ilike.%' + v + '%').order('followers', { ascending: false, nullsFirst: false }).limit(20); rows = r.data || []; }
        NO.found = rows;
        res.hidden = false;
        res.innerHTML = rows.length ? rows.map(function (m) { var on = NO.picked.some(function (x) { return x.id === m.id; }); return '<button type="button" class="m-sellers-dhit' + (on ? ' on' : '') + '" data-add="' + esc(m.id) + '">' + rcpRow(m, false).replace(/<a class="m-sellers-rcgo"[\s\S]*?<\/a>/, '') + '<span class="m-sellers-dplus">' + (on ? '담김' : '＋ 더하기') + '</span></button>'; }).join('') : '<div class="empty small">찾는 사람이 없어요</div>';
      }, 250);
    };
    document.addEventListener('click', function close(e) { if (!document.body.contains(el)) { document.removeEventListener('click', close); return; } if (!e.target.closest('.m-sellers-dsearch')) res.hidden = true; });
    drawImg();
    if (NO.mode === 'direct') NO.picked = await loadMembers(o.group_id);
    else if (o.group_id) NO.members = await loadMembers(o.group_id);
    setMode(NO.mode);
    el.onchange = async function (e) {
      if (!e.target.matches('[data-imgfile]') || !e.target.files[0]) return;
      var file = e.target.files[0];
      if (file.size > 8 * 1024 * 1024) { O.toast('8MB 넘는 사진은 못 올려요', true); return; }
      try { NO.img = demo() ? URL.createObjectURL(file) : await BB.upload(file, 'dm'); drawImg(); O.toast('사진을 붙였어요'); } catch (err) { console.warn(err); O.toast('사진을 올리지 못했어요', true); }
    };
    el.onclick = async function (e) {
      var ins = e.target.closest('[data-ins]');
      if (ins) { var s = ta.selectionStart || ta.value.length; ta.value = ta.value.slice(0, s) + ins.dataset.ins + ta.value.slice(ta.selectionEnd || s); ta.focus(); upd(); return; }
      var md = e.target.closest('[data-mode]'); if (md) { setMode(md.dataset.mode); return; }
      var wh = e.target.closest('[data-when]'); if (wh) { setWhen(wh.dataset.when); return; }
      var add = e.target.closest('[data-add]');
      if (add) { var m = (NO.found || []).find(function (x) { return x.id === add.dataset.add; }); if (m && !NO.picked.some(function (x) { return x.id === m.id; })) { NO.picked.push(m); drawRcp(); } add.classList.add('on'); var pl = add.querySelector('.m-sellers-dplus'); if (pl) pl.textContent = '담김'; return; }
      var rm = e.target.closest('[data-rm]'); if (rm) { NO.picked = NO.picked.filter(function (x) { return x.id !== rm.dataset.rm; }); drawRcp(); return; }
      if (e.target.closest('[data-imgdel]')) { NO.img = ''; drawImg(); return; }
      if (e.target.closest('[data-imgpick]')) { pickProductImage(function (u) { NO.img = u; drawImg(); }); return; }
      var b = e.target.closest('[data-act]'); if (!b) return;
      var saved = await saveOffer(o, f, $('[data-err]', el), NO); if (!saved) return;
      o = saved;
      if (b.dataset.act === 'draft') { O.toast('초안을 저장했어요'); O.go('offers'); return; }
      previewOffer(o);
    };
  }
  async function pickProductImage(done) {
    var list = [];
    if (!demo()) { var r = await O.sb.from('cat_products').select('name,images').eq('visible', true).order('updated_at', { ascending: false }).limit(300); list = (r.data || []).filter(function (p) { return p.images && p.images.length; }); }
    var body = document.createElement('div');
    body.innerHTML = list.length ? '<div class="m-sellers-pimg">' + list.map(function (p, i) { return '<button type="button" data-pi="' + i + '" title="' + esc(p.name) + '"><img src="' + esc(p.images[0]) + '" alt="" loading="lazy"><span>' + esc(p.name) + '</span></button>'; }).join('') + '</div>' : '<div class="empty">사진이 있는 상품이 없어요</div>';
    O.modal({ title: '상품 사진에서 고르기', wide: true, body: body, actions: [{ label: '닫기' }] });
    body.onclick = function (e) { var b = e.target.closest('[data-pi]'); if (!b) return; done(list[+b.dataset.pi].images[0]); var d = body.closest('dialog'); if (d) d.close(); O.toast('사진을 붙였어요'); };
  }
  async function saveOffer(o, f, err, NO) {
    var g = function (n) { return f.elements[n].value.trim(); };
    err.hidden = true;
    var direct = NO && NO.mode === 'direct';
    var row = { title: g('title'), group_id: direct ? (o.group_id || null) : (g('group_id') || null), brand: g('brand') || null, template: f.elements.template.value.trim(), link_mode: g('link_mode'), link_url: g('link_url') || null, image_url: NO ? (NO.img || null) : (o.image_url || null) };
    if (NO) { var at = NO.when === 'later' && f.elements.send_at.value ? new Date(f.elements.send_at.value) : null; row.send_at = at && !isNaN(at) ? at.toISOString() : null; }
    var later = NO && NO.when === 'later';
    var bad = !row.title ? '제안 이름을 적어 주세요' : direct ? (!NO.picked.length ? '받는 사람을 한 명 이상 더해 주세요' : '') : !row.group_id ? '보낼 그룹을 골라 주세요' : '';
    bad = bad || (later && !row.send_at ? '예약 시각을 골라 주세요' : later && new Date(row.send_at) <= Date.now() ? '예약 시각은 지금보다 뒤여야 해요' : '');
    bad = bad || (!row.template ? '문구를 적어 주세요'
      : row.link_mode === 'fixed' && !/^https?:\/\//.test(row.link_url || '') ? '링크 주소를 https:// 로 적어 주세요'
        : row.link_mode !== 'none' && row.template.indexOf('{링크}') < 0 ? '문구에 {링크} 자리를 넣어 주세요 (링크 없음으로 바꾸거나)' : '');
    if (bad) { err.hidden = false; err.textContent = bad; return null; }
    if (demo()) { if (o.id) Object.assign(o, row); else { o = Object.assign({ id: 'demo-o' + Date.now(), status: '초안', created_at: new Date().toISOString() }, row); DEMO.offers.unshift(o); } return o; }
    if (direct) {   // 직접 고른 사람 → '제안 직접 선택' 그룹 (이 제안 전용 · 다음에도 그룹으로 다시 씀)
      var cur = S.groups.find(function (x) { return x.id === row.group_id && x.memo === DIRECT; });
      if (!cur) {
        var nm = ('제안 · ' + row.title).slice(0, 52), ins = await O.sb.from('cat_sm_groups').insert({ name: nm, max_members: 5000, memo: DIRECT }).select().single();
        if (ins.error && ins.error.code === '23505') ins = await O.sb.from('cat_sm_groups').insert({ name: (nm.slice(0, 44) + ' ' + new Date().toTimeString().slice(0, 8)), max_members: 5000, memo: DIRECT }).select().single();
        if (ins.error) { err.hidden = false; err.textContent = '받는 사람을 저장하지 못했어요: ' + ins.error.message; return null; }
        cur = ins.data; S.groups.unshift(Object.assign({ n: 0 }, cur));
      }
      var ids = NO.picked.map(function (x) { return x.id; });
      var del = await O.sb.from('cat_sm_group_members').delete().eq('group_id', cur.id).not('seller_id', 'in', '(' + ids.join(',') + ')');
      var add = await O.sb.rpc('cat_sm_group_add', { p_group: cur.id, p_ids: ids });
      if (del.error || add.error) { err.hidden = false; err.textContent = '받는 사람을 저장하지 못했어요: ' + (del.error || add.error).message; return null; }
      row.group_id = cur.id;
    }
    var r = o.id ? await O.sb.from('cat_sm_offers').update(row).eq('id', o.id).select().single() : await O.sb.from('cat_sm_offers').insert(row).select().single();
    if (r.error) { err.hidden = false; err.textContent = '저장하지 못했어요: ' + r.error.message; return null; }
    return r.data;
  }
  async function previewOffer(o) {
    var rows;
    if (demo()) {
      rows = (DEMO.members[o.group_id] || []).map(function (id) {
        var m = DEMO.rows.find(function (x) { return x.id === id; });
        var sent = DEMO.dms.some(function (d) { return d.seller_id === id; });
        return { seller_id: id, ig: m.ig, name: m.name, followers: m.followers, text: fillDemo(o, m), skip: sent ? '7일 안에 다른 제안을 받음' : null };
      });
    } else {
      var r = await O.sb.rpc('cat_sm_offer_preview', { p_offer: o.id });
      if (fail(r, '미리보기를 만들지 못했어요')) return;
      rows = r.data || [];
    }
    var go = rows.filter(function (x) { return !x.skip; }), skip = rows.filter(function (x) { return x.skip; }), later = isLater(o);
    var body = document.createElement('div');
    body.innerHTML = '<p style="margin:0 0 10px"><b>' + go.length + '명</b>에게 ' + (later ? '<b>' + esc(atText(o.send_at)) + '</b> 부터 ' : '') + '보내요' + (skip.length ? ' · <span class="muted">' + skip.length + '명은 빠져요</span>' : '') + '</p>' +
      (go.length ? '<div class="m-sellers-pv">' + go.slice(0, 200).map(function (x) {
        return '<div class="m-sellers-pvi"><div class="m-sellers-pvh">' + igLink(x.ig) + ' <span class="muted small">' + esc(x.name || '') + ' · ' + short(x.followers) + '</span></div><div class="m-sellers-bubble">' + esc(x.text) + '</div></div>';
      }).join('') + (go.length > 200 ? '<p class="muted small">… 그 밖 ' + (go.length - 200) + '명</p>' : '') + '</div>' : '<div class="empty">보낼 사람이 없어요</div>') +
      (skip.length ? '<details class="m-sellers-skip"><summary>빠지는 사람 ' + skip.length + '명</summary>' + skip.map(function (x) { return '<div>' + igLink(x.ig) + ' <span class="muted small">— ' + esc(x.skip) + '</span></div>'; }).join('') + '</details>' : '') +
      '<p class="muted small" style="margin:12px 0 0">[보내기]를 누르면 대기열에 들어가고, 보내기 스위치가 켜져 있을 때 맥미니가 하루 최대 · 간격을 지켜 하나씩 보내요.' + (S.settings && !S.settings.send_on ? ' <b>지금은 스위치가 꺼져 있어 쌓아 두기만 해요.</b>' : '') + '</p>';
    O.modal({
      title: '미리보기 — ' + o.title, wide: true, body: body,
      actions: [{ label: '고치기' }, {
        label: go.length + '명에게 ' + (later ? '예약하기' : '보내기'), primary: true, onClick: async function (cl) {
          if (later && !isLater(o)) { O.toast('예약 시각이 지났어요 — [고치기]에서 다시 골라 주세요', true); return; }
          if (!go.length) { O.toast('보낼 사람이 없어요', true); return; }
          if (!(await O.confirm(go.length + '명에게 ' + (later ? atText(o.send_at) + ' 부터 보낼까요?' : '보낼까요?'), (later ? '그 시각 전에는 나가지 않아요. 목록에서 [예약 바꾸기] · [멈춤]으로 바꿀 수 있어요. ' : '') + '대기열에 넣은 뒤에는 같은 사람에게 이 제안을 다시 보낼 수 없어요. 남은 대기는 [멈춤] · [남은 대기 취소]로 막을 수 있어요.', '보내기'))) return;
          if (demo()) { demoNote(); cl(); O.go('offers'); return; }
          var r = await O.sb.rpc('cat_sm_offer_send', { p_offer: o.id, p_by: '관리자' });
          if (fail(r, '대기열에 넣지 못했어요')) return;
          O.toast(r.data.queued + '명 ' + (later ? atText(o.send_at) + ' 예약했어요' : '대기열에 넣었어요') + (r.data.skipped ? ' · ' + r.data.skipped + '명 건너뜀' : ''));
          cl(); O.go('offers');
        }
      }]
    });
  }
  function fillDemo(o, m) {
    return o.template.split('{이름}').join(m.name || m.ig).split('{아이디}').join('@' + m.ig).split('{브랜드}').join(o.brand || '')
      .split('{링크}').join(o.link_mode === 'each' ? '(보낼 때 이 분 전용 카탈로그 링크)' : o.link_mode === 'fixed' ? o.link_url : '');
  }

  O.register({ id: 'offers', group: 'seller', order: 30, title: '협업 제안', icon: 'send', routes: ['offers'], render: renderOffers });
})();
