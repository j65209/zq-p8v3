// 블로그페이 상품 사진 대신 받기 (12-10)
// 블로그페이가 브라우저에서 바로 오는 사진 요청을 막아(403 → 사진 깨짐) 공구 사이트 · 오피스에서 이 주소로 받는다.
// 블로그페이 상품 사진 주소(brightbeed.shop.blogpay.co.kr/img/...)만 받는다 — 다른 주소는 거절.
const HOST = "brightbeed.shop.blogpay.co.kr";
Deno.serve(async (req: Request) => {
  const u = new URL(req.url).searchParams.get("u") || "";
  let t: URL;
  try { t = new URL(u); } catch { return new Response("bad url", { status: 400 }); }
  if (t.protocol !== "https:" || t.hostname !== HOST || !t.pathname.startsWith("/img/") || !/\.(jpe?g|png|gif|webp)$/i.test(t.pathname)) {
    return new Response("not allowed", { status: 403 });
  }
  const r = await fetch(t.toString(), { headers: { "User-Agent": "BrightbeedGongu/1.0" } });
  const ct = r.headers.get("content-type") || "";
  if (!r.ok || !ct.startsWith("image/")) return new Response("upstream " + r.status, { status: 502 });
  return new Response(r.body, {
    headers: {
      "Content-Type": ct,
      "Cache-Control": "public, max-age=604800, immutable",
      "Access-Control-Allow-Origin": "*",
      "Cross-Origin-Resource-Policy": "cross-origin",
    },
  });
});
