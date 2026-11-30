/* llm-study 진도 저장 API (Cloudflare Worker + D1)
 *
 * 인증: 브라우저가 만든 무작위 동기화 키를 Authorization: Bearer 로 보낸다.
 *       서버에는 키의 SHA-256 해시만 저장한다(키 원문은 저장·로그하지 않음).
 * GET    /api/progress            → 200 {data, rev} | 404
 * PUT    /api/progress  {data, baseRev} → 200 {rev} | 409 {data, rev} (다른 기기가 먼저 저장함)
 * DELETE /api/progress            → 204
 */
const KEY_RE = /^[A-Z2-7]{24}$/;      // base32, 120비트
const MAX_BODY = 512 * 1024;          // 512KB

function json(body, status = 200) {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

async function keyId(req) {
  const m = /^Bearer\s+([A-Za-z2-7-]{24,40})$/.exec(req.headers.get("authorization") || "");
  if (!m) return null;
  const key = m[1].replace(/-/g, "").toUpperCase();
  if (!KEY_RE.test(key)) return null;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("llmstudy:" + key));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}

function isObj(x) { return x && typeof x === "object" && !Array.isArray(x); }

async function handleApi(req, env, url) {
  if (url.pathname !== "/api/progress") return json({ error: "not_found" }, 404);
  // 같은 출처 요청만 받는다(브라우저가 Origin을 붙이는 경우)
  const origin = req.headers.get("origin");
  if (origin && origin !== url.origin) return json({ error: "forbidden_origin" }, 403);

  const id = await keyId(req);
  if (!id) return json({ error: "bad_key" }, 401);

  if (req.method === "GET") {
    const row = await env.DB.prepare("SELECT data, rev FROM progress WHERE id = ?").bind(id).first();
    if (!row) return json({ error: "no_data" }, 404);
    return json({ data: JSON.parse(row.data), rev: row.rev });
  }

  if (req.method === "PUT") {
    const len = Number(req.headers.get("content-length") || 0);
    if (len > MAX_BODY) return json({ error: "too_large" }, 413);
    const text = await req.text();
    if (text.length > MAX_BODY) return json({ error: "too_large" }, 413);
    let body;
    try { body = JSON.parse(text); } catch { return json({ error: "bad_json" }, 400); }
    if (!isObj(body) || !isObj(body.data) || body.data.v !== 1 || !Number.isInteger(body.baseRev) || body.baseRev < 0) {
      return json({ error: "bad_body" }, 400);
    }
    const data = JSON.stringify(body.data);
    const now = new Date().toISOString();
    let res;
    if (body.baseRev === 0) {
      // 처음 저장: 아직 행이 없을 때만 만든다
      res = await env.DB.prepare("INSERT INTO progress (id, data, rev, updated_at) VALUES (?, ?, 1, ?) ON CONFLICT(id) DO NOTHING")
        .bind(id, data, now).run();
    } else {
      // 낙관적 잠금: 내가 마지막으로 본 rev일 때만 덮어쓴다
      res = await env.DB.prepare("UPDATE progress SET data = ?, rev = rev + 1, updated_at = ? WHERE id = ? AND rev = ?")
        .bind(data, now, id, body.baseRev).run();
    }
    if (res.meta.changes === 1) return json({ rev: body.baseRev + 1 });
    const row = await env.DB.prepare("SELECT data, rev FROM progress WHERE id = ?").bind(id).first();
    if (!row) return json({ error: "no_data" }, 404); // baseRev>0 인데 행이 없음 → 클라이언트가 0으로 다시 시도
    return json({ data: JSON.parse(row.data), rev: row.rev }, 409);
  }

  if (req.method === "DELETE") {
    await env.DB.prepare("DELETE FROM progress WHERE id = ?").bind(id).run();
    return json(null, 204);
  }

  return json({ error: "method_not_allowed" }, 405);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) {
      try { return await handleApi(req, env, url); }
      catch (e) { console.error("api error", e && e.message); return json({ error: "server_error" }, 500); }
    }
    return env.ASSETS.fetch(req);
  }
};
