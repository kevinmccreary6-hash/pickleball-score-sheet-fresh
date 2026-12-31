// Cypress Woods Pickleball Match Hub: shared data API (Cloudflare Worker + D1)
const SEED_URL = "https://raw.githubusercontent.com/kevinmccreary6-hash/pickleball-score-sheet-fresh/8b281731755d646abfad67e1742542a87cb1e5cb/default-data.js";
const COOKIE = "cw_s";
const SESSION_DAYS = 180;
const KEY_RE = /^cw[A-Za-z0-9_\-]{1,120}$/;
const enc = new TextEncoder();
let ready = false;

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
const randomHex = n => hex(crypto.getRandomValues(new Uint8Array(n)));

async function meta(env, k) {
  const r = await env.DB.prepare("SELECT v FROM meta WHERE k=?").bind(k).first();
  return r ? r.v : null;
}
const setMeta = (env, k, v) =>
  env.DB.prepare("INSERT INTO meta(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, v).run();

async function init(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS store(key TEXT PRIMARY KEY, value TEXT, ver INTEGER NOT NULL DEFAULT 1, updated_at TEXT)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS attempts(ip TEXT, ts INTEGER)")
  ]);
  if (!(await meta(env, "seeded"))) await seed(env);
  ready = true;
}

// One-time load of the starting rosters into the database.
async function seed(env) {
  try {
    const res = await fetch(SEED_URL);
    if (!res.ok) return;
    const txt = await res.text();
    const backup = JSON.parse(txt.slice(txt.indexOf("{"), txt.lastIndexOf("}") + 1));
    const rows = [["cwPickleballTeams_v1", JSON.stringify(backup.teams)]];
    for (const t of backup.teams) {
      const d = backup.data[t.id] || {};
      if (d.draft) rows.push(["cwDraft_" + t.id, JSON.stringify(d.draft)]);
      if (Array.isArray(d.roster)) rows.push(["cwRoster_" + t.id, JSON.stringify(d.roster)]);
      if (Array.isArray(d.weeks)) rows.push(["cwWeeks_" + t.id, JSON.stringify(d.weeks)]);
      if (Array.isArray(d.weekLocs)) rows.push(["cwWeekLocs_" + t.id, JSON.stringify(d.weekLocs)]);
      if (Array.isArray(d.archive)) rows.push(["cwArchive_" + t.id, JSON.stringify(d.archive)]);
    }
    const now = new Date().toISOString();
    await env.DB.batch([
      ...rows.map(([k, v]) => env.DB.prepare("INSERT OR IGNORE INTO store(key,value,ver,updated_at) VALUES(?,?,1,?)").bind(k, v, now)),
      env.DB.prepare("INSERT OR IGNORE INTO meta(k,v) VALUES('seeded',?)").bind(now)
    ]);
  } catch (e) { /* try again on a later request */ }
}

async function hashPass(pass, salt) {
  const key = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 100000 }, key, 256));
}
async function sign(secret, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(msg)));
}
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function sessionCookie(env) {
  const secret = await meta(env, "secret");
  const exp = String(Date.now() + SESSION_DAYS * 86400000);
  return `${COOKIE}=${exp}.${await sign(secret, exp)}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
}
async function authed(req, env) {
  const m = (req.headers.get("cookie") || "").match(new RegExp("(?:^|;\\s*)" + COOKIE + "=(\\d+)\\.([0-9a-f]+)"));
  if (!m || Number(m[1]) < Date.now()) return false;
  const secret = await meta(env, "secret");
  return !!secret && safeEqual(await sign(secret, m[1]), m[2]);
}
async function checkPass(env, pass) {
  const stored = await meta(env, "pass");
  if (!stored || typeof pass !== "string") return false;
  const [salt, h] = stored.split(":");
  return safeEqual(await hashPass(pass, salt), h);
}
async function tooManyAttempts(env, ip) {
  const since = Date.now() - 15 * 60000;
  await env.DB.prepare("DELETE FROM attempts WHERE ts<?").bind(since).run();
  const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM attempts WHERE ip=?").bind(ip).first();
  return r.n >= 10;
}
const validNew = p => typeof p === "string" && p.length >= 6 && p.length <= 100;

async function api(req, env, url) {
  const path = url.pathname;
  const method = req.method;
  const ip = req.headers.get("cf-connecting-ip") || "unknown";
  const body = method === "GET" ? {} : await req.json().catch(() => ({}));
  const isSetup = !!(await meta(env, "pass"));

  if (path === "/api/status") return json({ setup: isSetup, signedIn: isSetup && (await authed(req, env)) });

  if (path === "/api/setup" && method === "POST") {
    if (isSetup) return json({ error: "A passcode is already set." }, 409);
    if (!validNew(body.passcode)) return json({ error: "Passcode must be at least 6 characters." }, 400);
    const salt = randomHex(16);
    const r = await env.DB.prepare("INSERT OR IGNORE INTO meta(k,v) VALUES('pass',?)").bind(salt + ":" + (await hashPass(body.passcode, salt))).run();
    if (!r.meta.changes) return json({ error: "A passcode is already set." }, 409);
    await setMeta(env, "secret", randomHex(32));
    await env.DB.prepare("INSERT OR IGNORE INTO meta(k,v) VALUES('seeded','skipped')").run();
    return json({ ok: true }, 200, { "set-cookie": await sessionCookie(env) });
  }

  if (path === "/api/login" && method === "POST") {
    if (await tooManyAttempts(env, ip)) return json({ error: "Too many tries. Wait 15 minutes and try again." }, 429);
    if (!(await checkPass(env, body.passcode))) {
      await env.DB.prepare("INSERT INTO attempts(ip,ts) VALUES(?,?)").bind(ip, Date.now()).run();
      return json({ error: "That passcode is not right." }, 401);
    }
    return json({ ok: true }, 200, { "set-cookie": await sessionCookie(env) });
  }

  if (path === "/api/logout" && method === "POST")
    return json({ ok: true }, 200, { "set-cookie": `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax` });

  if (!isSetup || !(await authed(req, env))) return json({ error: "auth", setup: isSetup }, 401);

  if (path === "/api/passcode" && method === "POST") {
    if (await tooManyAttempts(env, ip)) return json({ error: "Too many tries. Wait 15 minutes and try again." }, 429);
    if (!(await checkPass(env, body.current))) {
      await env.DB.prepare("INSERT INTO attempts(ip,ts) VALUES(?,?)").bind(ip, Date.now()).run();
      return json({ error: "Current passcode is not right." }, 401);
    }
    if (!validNew(body.passcode)) return json({ error: "New passcode must be at least 6 characters." }, 400);
    const salt = randomHex(16);
    await setMeta(env, "pass", salt + ":" + (await hashPass(body.passcode, salt)));
    await setMeta(env, "secret", randomHex(32)); // signs everyone out
    return json({ ok: true }, 200, { "set-cookie": await sessionCookie(env) });
  }

  if (path === "/api/state" && method === "GET") {
    const { results } = await env.DB.prepare("SELECT key,value,ver FROM store").all();
    const items = {};
    for (const r of results) items[r.key] = { value: r.value, ver: r.ver };
    return json({ items });
  }

  if (path === "/api/versions" && method === "GET") {
    const { results } = await env.DB.prepare("SELECT key,ver FROM store").all();
    const vers = {};
    for (const r of results) vers[r.key] = r.ver;
    return json({ vers });
  }

  if (path.startsWith("/api/kv/")) {
    const key = decodeURIComponent(path.slice(8));
    if (!KEY_RE.test(key)) return json({ error: "bad key" }, 400);
    const current = () => env.DB.prepare("SELECT value,ver FROM store WHERE key=?").bind(key).first();
    if (method === "GET") {
      const row = await current();
      return json(row ? { value: row.value, ver: row.ver } : { value: null, ver: 0 });
    }
    if (method === "PUT") {
      const value = body.value === null ? null : String(body.value ?? "");
      if (value !== null && value.length > 900000) return json({ error: "too large" }, 413);
      const base = Number(body.base) || 0;
      const now = new Date().toISOString();
      const r = base === 0
        ? await env.DB.prepare("INSERT OR IGNORE INTO store(key,value,ver,updated_at) VALUES(?,?,1,?)").bind(key, value, now).run()
        : await env.DB.prepare("UPDATE store SET value=?, ver=ver+1, updated_at=? WHERE key=? AND ver=?").bind(value, now, key, base).run();
      const row = await current();
      if (!r.meta.changes) return json({ conflict: true, value: row ? row.value : null, ver: row ? row.ver : 0 }, 409);
      return json({ ok: true, ver: row.ver });
    }
  }
  return json({ error: "not found" }, 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        await init(env);
        return await api(req, env, url);
      } catch (e) {
        return json({ error: "server", detail: String(e && e.message || e) }, 500);
      }
    }
    if (env.ASSETS) return env.ASSETS.fetch(req);
    return new Response("Not found", { status: 404 });
  }
};
