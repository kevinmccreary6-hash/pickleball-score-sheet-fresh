// Basic checks. Runs the preview version of the site on this computer with made-up players
// and uses it like a club member would. Never touches the live site or anything on Cloudflare.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { sample, sampleRows, sampleSql } from "../preview/sample-sql.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const wrangler = join(root, "node_modules/.bin/wrangler");
const PORT = process.env.PORT || "8799";
const SITE = `http://localhost:${PORT}`;
const PASSCODE = "local-check-only";
const read = p => readFileSync(join(root, p), "utf8");
const config = p => JSON.parse(read(p).replace(/^\s*\/\/.*$/gm, ""));
let failed = 0;
async function check(name, fn) {
  try { await fn(); console.log("PASS  " + name); }
  catch (e) { failed++; console.log("FAIL  " + name + "\n      " + String(e?.message || e).split("\n").slice(0, 12).join("\n      ")); }
}

await check("the preview can't reach the club's real data", () => {
  const live = config("api/wrangler.jsonc"), page = config("static/wrangler.jsonc"), preview = config("preview/wrangler.jsonc");
  assert.equal(live.name, "cypresswoodspickleball");
  assert.equal(page.name, "cypresswoodspickleball-static");
  assert.deepEqual(live.d1_databases.map(d => [d.binding, d.database_id]), [["DB", "fad59f99-6a42-4682-8ed4-ad221fe1dafd"]]);
  assert.deepEqual(live.services, [{ binding: "ASSETS", service: "cypresswoodspickleball-static" }]);
  assert.equal(preview.name, "cypresswoodspickleball-preview");
  assert.deepEqual(preview.d1_databases.map(d => d.database_id), ["e0f21d4a-040d-48d7-aa89-52538ea393ea"]);
  assert.equal(preview.services, undefined);
});

await check("starter data only has made-up contact details", () => {
  const text = JSON.stringify(sample);
  for (const mail of text.match(/[\w.+-]+@[\w.-]+/g) || []) assert.match(mail, /@example\.com$/, "an email that isn't @example.com is in default-data.js");
  for (const tel of text.match(/\(\d{3}\) ?\d{3}-\d{4}/g) || []) assert.match(tel, /^\(555\) 555-01/, "a phone number that isn't (555) 555-01xx is in default-data.js");
});

const tmp = mkdtempSync(join(tmpdir(), "pickleball-check-"));
const local = ["-c", "preview/wrangler.jsonc", "--persist-to", tmp];
const env = { ...process.env, WRANGLER_SEND_METRICS: "false", CLOUDFLARE_API_TOKEN: "" };
let server, browser, log = "";
try {
  execFileSync(process.execPath, ["preview/build.mjs"], { cwd: root, stdio: "inherit" });
  writeFileSync(join(tmp, "sample.sql"), sampleSql());
  execFileSync(wrangler, ["d1", "execute", "DB", "--local", "--yes", "--file", join(tmp, "sample.sql"), ...local], { cwd: root, env, stdio: "pipe" });
  server = spawn(wrangler, ["dev", "--local", "--port", PORT, "--show-interactive-dev-session=false", ...local], { cwd: root, env, detached: true });
  for (const s of [server.stdout, server.stderr]) s.on("data", d => { log += d; });
  for (let i = 0; ; i++) {
    if (i > 120) throw new Error("The local copy did not start:\n" + log.slice(-2000));
    try { if ((await fetch(SITE + "/api/status")).ok) break; } catch {}
    await new Promise(r => setTimeout(r, 500));
  }

  const post = (path, body) => fetch(SITE + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const setup = await post("/api/setup", { passcode: PASSCODE });
  assert.equal(setup.status, 200, "could not set the local passcode");
  const cookie = setup.headers.get("set-cookie").split(";")[0];
  const saved = async () => {
    const { items } = await (await fetch(SITE + "/api/state", { headers: { cookie } })).json();
    return Object.fromEntries(Object.entries(items).map(([k, it]) => [k, JSON.parse(it.value)]));
  };
  const byName = list => [...list].sort((a, b) => `${a.first} ${a.last}`.localeCompare(`${b.first} ${b.last}`));
  const before = Object.fromEntries(sampleRows().map(([k, v]) => [k, JSON.parse(v)]));

  await check("club data is refused without the passcode", async () => {
    assert.equal((await fetch(SITE + "/api/state")).status, 401);
    assert.equal((await fetch(SITE + "/api/kv/cwPickleballTeams_v1")).status, 401);
    assert.equal((await fetch(SITE + "/api/kv/cwPickleballTeams_v1", { method: "PUT", body: "{}" })).status, 401);
    assert.equal((await post("/api/login", { passcode: "wrong-passcode" })).status, 401);
    assert.equal((await post("/api/setup", { passcode: "take-over" })).status, 409);
  });

  await check("an out-of-date screen can't overwrite newer data", async () => {
    const put = (value, base) => fetch(SITE + "/api/kv/cwCheck", { method: "PUT", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify({ value, base }) });
    assert.equal((await put('"first"', 0)).status, 200);
    assert.equal((await put('"second"', 1)).status, 200);
    assert.equal((await put('"stale"', 1)).status, 409);
    assert.equal((await saved()).cwCheck, "second");
  });

  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const settled = async (what, test) => {
    for (let i = 0; i < 40; i++) { if (test(await saved())) return; await new Promise(r => setTimeout(r, 250)); }
    throw new Error("not saved: " + what);
  };
  const open = async id => { await page.goto(SITE + "/#team=" + id); await page.reload(); await page.locator("#teamWorkspace").waitFor(); };

  await check("signing in shows every team", async () => {
    await page.goto(SITE);
    await page.fill("#cwPass", PASSCODE);
    await page.click("#cwGateBtn");
    await page.locator("#teamGrid .team-card").first().waitFor();
    assert.deepEqual(await page.locator(".team-card-name").allTextContents(), sample.teams.map(t => t.name));
  });

  await check("every player shows, and opening each screen loses nothing", async () => {
    for (const { id } of sample.teams) {
      await open(id);
      for (const tab of ["scores", "roster", "saved", "setup"]) await page.click(`.tab[data-tab="${tab}"]`);
      await page.click('.tab[data-tab="roster"]');
      await page.click('[data-subtab="players"]');
      const cards = (await page.locator(".player-card-name").allTextContents()).join("\n");
      assert.equal(await page.locator(".player-card").count(), before["cwRoster_" + id].length);
      for (const p of before["cwRoster_" + id]) assert.ok(cards.includes(`${p.first} ${p.last}`), "a player is missing from the screen");
    }
    await page.waitForTimeout(1500); // longer than the page's save delay
    const now = await saved();
    delete now.cwCheck;
    for (const k of Object.keys(before)) {
      const same = k.startsWith("cwRoster_") ? byName : x => x;
      assert.deepEqual(same(now[k]), same(before[k]), k + " changed just by looking at it");
    }
  });

  const [{ id: A }, { id: B }] = sample.teams;

  await check("adding a player and changing availability is saved", async () => {
    await open(A);
    await page.click('.tab[data-tab="roster"]');
    await page.locator(".avail-btn").first().click();
    await page.click('[data-subtab="players"]');
    await page.click("#openAddPlayerBtn");
    await page.fill("#pmFirst", "Zed");
    await page.fill("#pmLast", "Checker");
    await page.click("#playerModalSaveBtn");
    await settled("new player", s => s["cwRoster_" + A].some(p => p.last === "Checker"));
    const now = await saved(), old = byName(before["cwRoster_" + A]);
    const others = byName(now["cwRoster_" + A].filter(p => p.last !== "Checker"));
    assert.equal(others.filter((p, i) => JSON.stringify(p.avail) !== JSON.stringify(old[i].avail)).length, 1, "exactly one player's availability should change");
    const noAvail = list => list.map(({ avail, ...p }) => p);
    assert.deepEqual(noAvail(others), noAvail(old), "existing players changed");
    assert.deepEqual(byName(now["cwRoster_" + B]), byName(before["cwRoster_" + B]), "the other team's players changed");
  });

  await check("scores add up, and a saved match is kept", async () => {
    await open(A);
    await page.click('.tab[data-tab="scores"]');
    for (let m = 0; m < 9; m++) for (let g = 0; g < 2; g++) {
      await page.fill(`#rounds input[data-match="${m}"][data-game="${g}"][data-side="0"]`, g ? "7" : "11");
      await page.fill(`#rounds input[data-match="${m}"][data-game="${g}"][data-side="1"]`, g ? "11" : "4");
    }
    assert.equal(await page.textContent("#homeTotal"), "9");
    assert.equal(await page.textContent("#awayTotal"), "9");
    assert.equal(await page.textContent("#scoreStatusText"), "OK");
    await page.click("#saveMatchSnapshotBtn");
    const count = before["cwArchive_" + A].length + 1;
    await settled("match", s => s["cwArchive_" + A].length === count);
    await open(A);
    await page.click('.tab[data-tab="saved"]');
    assert.equal(await page.textContent("#savedCountVal"), String(count));
    assert.deepEqual((await saved())["cwArchive_" + A].slice(1), before["cwArchive_" + A], "older saved matches changed");
  });

  await check("the page has no script errors", () => assert.deepEqual(errors, []));
  if (process.env.SCREENSHOT) { await page.goto(SITE + "/#"); await page.reload(); await page.locator(".team-card").first().waitFor(); await page.screenshot({ path: process.env.SCREENSHOT }); }
} catch (e) {
  failed++;
  console.log("FAIL  the checks could not finish\n      " + String(e?.stack || e) + (e?.stderr ? "\n" + e.stderr : ""));
} finally {
  await browser?.close();
  if (server?.pid) try { process.kill(-server.pid, "SIGTERM"); } catch {}
  await new Promise(r => setTimeout(r, 500));
  rmSync(tmp, { recursive: true, force: true, maxRetries: 3 });
}
console.log(failed ? `\n${failed} check(s) failed.` : "\nAll checks passed.");
process.exit(failed ? 1 : 0);
