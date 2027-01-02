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

// Phone pictures of the busiest screens, for looking at by eye: SCREENSHOTS=<folder> npm run check
async function shots(p, dir, openRoster) {
  for (const [name, w, h] of [["", 360, 740], ["-sideways", 740, 360]]) {
    await p.setViewportSize({ width: w, height: h });
    for (const t of ["setup", "scores", "saved"]) { await p.click(`.tab[data-tab="${t}"]`); await p.screenshot({ path: join(dir, t + name + ".png") }); }
  }
  await p.setViewportSize({ width: 360, height: 740 });
  await openRoster();
  await p.screenshot({ path: join(dir, "roster.png") });
  await p.locator(".player-table-wrap").evaluate(e => { e.scrollIntoView(); e.scrollTop = 300; e.scrollLeft = 60; });
  await p.screenshot({ path: join(dir, "availability.png") });
  await p.setViewportSize({ width: 740, height: 360 });
  await p.screenshot({ path: join(dir, "availability-sideways.png") });
  await p.click('[data-subtab="players"]');
  await p.locator("[data-card-edit]").first().click();
  await p.setViewportSize({ width: 740, height: 170 });
  await p.focus("#pmEmail");
  await p.waitForTimeout(200);
  await p.screenshot({ path: join(dir, "popup-sideways-keyboard.png") });
  await p.setViewportSize({ width: 360, height: 420 });
  await p.focus("#pmFirst");
  await p.waitForTimeout(200);
  await p.screenshot({ path: join(dir, "popup-keyboard.png") });
  await p.setViewportSize({ width: 360, height: 740 });
  await p.click("#playerModalCancelBtn");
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

  await check("availability printing selects its landscape sheet", async () => {
    await open(A);
    await page.click('.tab[data-tab="roster"]');
    await page.evaluate(() => { window.print = () => {}; });
    await page.click("#printAvailabilityBtn");
    await page.emulateMedia({ media: "print" });
    const printStyles = await page.evaluate(() => ({
      availability: getComputedStyle(document.querySelector("#availabilityPrintSheet")).display,
      score: getComputedStyle(document.querySelector("#printSheet")).display,
      mode: document.body.classList.contains("availability-print-mode")
    }));
    assert.deepEqual(printStyles, { availability: "block", score: "none", mode: true });
    assert.ok(await page.locator("#availabilityPrintTable tbody tr").count() > 0);
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    assert.equal(await page.locator("body").evaluate(el => el.classList.contains("availability-print-mode")), false);
    assert.equal(await page.locator("#availabilityPrintSheet").evaluate(el => getComputedStyle(el).display), "none");
    await page.emulateMedia({ media: "screen" });
  });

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
    assert.equal(await page.textContent("#scoreStatusText"), "");
    assert.equal(await page.locator("#scoreStatusBox").evaluate(el => el.classList.contains("error")), false);
    await page.evaluate(() => { window.print = () => window.dispatchEvent(new Event("afterprint")); });
    await page.click("#printBtn");
    assert.equal(await page.textContent("#pScoreStatusText"), "");
    assert.equal(await page.locator("#pScoreStatusBox").evaluate(el => el.classList.contains("error")), false);
    assert.equal(await page.locator("#pCheck").evaluate(el => el.classList.contains("bad")), false);
    await page.emulateMedia({ media: "print" });
    assert.equal(await page.locator("#printSheet").evaluate(el => getComputedStyle(el).display), "none");
    await page.emulateMedia({ media: "screen" });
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

  // A second person on a phone, signed in separately.
  const phone = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  const p2 = await phone.newPage();
  p2.setDefaultTimeout(10000);
  p2.on("pageerror", e => errors.push("phone: " + e.message));
  await p2.goto(SITE);
  await p2.fill("#cwPass", PASSCODE);
  await p2.click("#cwGateBtn");
  await p2.locator(".team-card").first().waitFor();
  const openPhone = async (id, tab) => { await p2.goto(SITE + "/#team=" + id); await p2.reload(); await p2.locator("#teamWorkspace").waitFor(); await p2.click(`.tab[data-tab="${tab}"]`); };
  const sheet = async id => (await saved())["cwDraft_" + id];
  const box = (m, g, side) => `#rounds input[data-match="${m}"][data-game="${g}"][data-side="${side}"]`;

  await check("two people editing at once both keep their changes", async () => {
    await open(B); await page.click('.tab[data-tab="roster"]');
    await openPhone(B, "roster");
    const start = byName((await saved())["cwRoster_" + B]);
    const cell = (who, p, w) => who.locator(`.avail-btn[data-p="${p}"][data-w="${w}"]`);
    await Promise.all([cell(page, 0, 0).click(), cell(p2, 1, 1).click()]);
    await settled("both taps", s => { const l = byName(s["cwRoster_" + B]); return l[0].avail[0] !== start[0].avail[0] && l[1].avail[1] !== start[1].avail[1]; });
    const end = byName((await saved())["cwRoster_" + B]);
    start[0].avail[0] = end[0].avail[0]; start[1].avail[1] = end[1].avail[1];
    assert.deepEqual(end, start, "something else in the player list changed");

    await open(B); await page.click('.tab[data-tab="scores"]');
    await openPhone(B, "scores");
    await Promise.all([page.fill(box(0, 0, 0), "11"), p2.fill(box(4, 1, 1), "6")]);
    await settled("both scores", s => s["cwDraft_" + B].scores[0][0][0] === 11 && s["cwDraft_" + B].scores[4][1][1] === 6);
    // The desktop box is still focused, so its screen is behind. Typing more must not undo the phone's score.
    await p2.fill(box(5, 0, 0), "3");
    await settled("phone score", s => s["cwDraft_" + B].scores[5][0][0] === 3);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.waitForTimeout(800);
    await page.fill(box(0, 0, 0), "");
    await settled("cleared box", s => s["cwDraft_" + B].scores[0][0][0] === null);
    assert.equal((await sheet(B)).scores[5][0][0], 3, "the other person's score was undone");
  });

  await check("no signal: never says Saved, and the change survives a reload", async () => {
    await openPhone(B, "scores");
    const route = r => r.abort();
    await p2.route("**/api/**", route);
    await p2.fill(box(7, 0, 0), "9");
    await p2.locator("#unsentNote:not(.hidden)").waitFor();
    assert.match(await p2.textContent("#saveStatus"), /Not saved yet/);
    assert.notEqual((await sheet(B)).scores[7][0][0], 9);
    await p2.reload();
    await p2.getByText("Your unsent changes are safe").waitFor();
    // Meanwhile someone else saves a different score.
    await page.fill(box(8, 0, 0), "5");
    await settled("other score", s => s["cwDraft_" + B].scores[8][0][0] === 5);
    await p2.unroute("**/api/**", route);
    await settled("kept score", s => s["cwDraft_" + B].scores[7][0][0] === 9);
    assert.equal((await sheet(B)).scores[8][0][0], 5);
    await p2.waitForTimeout(500);
    assert.equal(await p2.evaluate(() => Object.keys(localStorage).length), 0, "changes were left on the phone after saving");
  });

  await check("combining changes follows the rules", async () => {
    const merge = (k, ...v) => p2.evaluate(([k, v]) => JSON.parse(CW.merge(k, ...v.map(x => JSON.stringify(x)))), [k, v]);
    const P = (first, last, avail, more = {}) => ({ first, last, cell: "", email: "", avail, notes: "", ...more });
    const ann = P("Ann", "Lee", ["Y", "", ""]), bob = P("Bob", "Ray", ["", "", ""]), cy = P("Cy", "Poe", ["N", "", ""]);
    const R = "cwRoster_x", names = l => l.map(p => p.first).sort().join();
    assert.equal(names(await merge(R, [ann, bob], [ann, bob, cy], [ann])), "Ann,Cy", "add and remove");
    assert.equal(names(await merge(R, [ann, bob], [ann, P("Bob", "Ray", ["Y", "", ""])], [ann])), "Ann,Bob", "a player someone is updating isn't removed");
    assert.deepEqual(await merge(R, [ann], [P("Ann", "Lee", ["Y", "N", ""])], [P("Anne", "Lee", ["Y", "", ""], { cell: "1" })]), [P("Anne", "Lee", ["Y", "N", ""], { cell: "1" })], "renamed");
    assert.equal((await merge(R, [ann], [ann, cy], [ann, cy])).length, 2, "same player added twice");
    assert.equal((await merge("cwPickleballTeams_v1", [{ id: "a", name: "A" }], [{ id: "a", name: "A" }, { id: "b", name: "B" }], [{ id: "a", name: "A" }, { id: "c", name: "C" }])).length, 3, "two new teams");
    assert.deepEqual((await merge("cwArchive_x", [{ id: "1" }, { id: "2" }], [{ id: "3" }, { id: "1" }, { id: "2" }], [{ id: "4" }, { id: "1" }])).map(m => m.id), ["4", "3", "1"]);
    const D = (o = {}) => ({ role: "home", homeTeam: "Us", awayTeam: "Them", home: ["a"], away: ["b"], scores: [[[null, null]]], ...o });
    const swapped = { role: "away", homeTeam: "Them", awayTeam: "Us", home: ["b"], away: ["a"] };
    for (const [t, m] of [[D({ scores: [[[11, null]]] }), D(swapped)], [D(swapped), D({ scores: [[[11, null]]] })]])
      assert.deepEqual(await merge("cwDraft_x", D(), t, m), D({ ...swapped, scores: [[[null, 11]]] }), "score follows its team after a swap");
  });

  await check("deleting a match and importing a backup ask first", async () => {
    await openPhone(A, "saved");
    const old = await saved();
    let asked = "", answer = false;
    p2.on("dialog", d => { asked = d.message(); return answer ? d.accept() : d.dismiss(); });
    await p2.locator("[data-del]").first().click();
    assert.match(asked, /for everyone/);
    await p2.click("#allTeamsBtn");
    asked = "";
    await p2.setInputFiles("#importBackupInput", { name: "b.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ teams: [], data: {} })) });
    await p2.getByText("Nothing was changed").waitFor();
    assert.match(asked, /ALL teams for EVERYONE/);
    await p2.waitForTimeout(1000);
    assert.deepEqual(await saved(), old, "something changed after tapping Cancel");
    await openPhone(A, "saved");
    answer = true;
    await p2.locator("[data-del]").first().click();
    await settled("deleted match", s => s["cwArchive_" + A].length === old["cwArchive_" + A].length - 1);
  });

  await check("phone: text is big enough, and pop-ups keep what's typed", async () => {
    await openPhone(A, "roster");
    const small = await p2.evaluate(() => [...document.querySelectorAll("input:not([type=file]):not([type=hidden]),select,textarea")].filter(i => parseFloat(getComputedStyle(i).fontSize) < 16).map(i => i.id || i.className));
    assert.deepEqual(small, [], "iPhones zoom in on text boxes under 16px");
    await p2.click('[data-subtab="players"]');
    await p2.locator("[data-card-edit]").first().click();
    await p2.fill("#pmNotes", "typed and not saved");
    await p2.setViewportSize({ width: 360, height: 330 }); // room left by a keyboard
    await p2.waitForTimeout(200);
    const save = await p2.locator("#playerModalSaveBtn").boundingBox();
    assert.ok(save.y >= 0 && save.y + save.height <= 330, "Save is off the screen");
    await p2.touchscreen.tap(180, 3);
    assert.equal(await p2.inputValue("#pmNotes"), "typed and not saved");
    assert.ok(await p2.locator("#playerModalBackdrop").isVisible(), "the pop-up closed and lost the typing");
    await p2.click("#playerModalCancelBtn");
    await p2.setViewportSize({ width: 360, height: 740 });
  });

  await check("phone: the boxes come sooner, and scores move to the next box", async () => {
    const top = sel => p2.locator(sel).first().evaluate(e => e.getBoundingClientRect().top);
    await openPhone(B, "scores");
    assert.ok(await top("#rounds input") < 360, "too much above the first score box");
    await p2.setViewportSize({ width: 740, height: 360 });
    assert.ok(await top("#rounds input") < 300, "no score box shows when the phone is sideways");
    await p2.setViewportSize({ width: 360, height: 740 });
    const tabs = await p2.locator(".tab").last().boundingBox();
    assert.ok(tabs.x + tabs.width <= 360, "the last tab is cut off");
    const at = () => p2.evaluate(() => { const d = document.activeElement.dataset; return [d.match, d.game, d.side].join(); });
    for (let m = 0; m < 2; m++) for (let g = 0; g < 2; g++) for (let s = 0; s < 2; s++) await p2.fill(box(m, g, s), "");
    await p2.click(box(0, 0, 0));
    await p2.keyboard.type("1"); assert.equal(await at(), "0,0,0");
    await p2.keyboard.type("1"); assert.equal(await at(), "0,0,1");
    await p2.keyboard.type("7"); assert.equal(await at(), "0,1,0");
    await p2.click(box(0, 0, 1)); await p2.keyboard.type("8"); assert.equal(await at(), "0,0,1", "a correction should stay put");
    await settled("typed scores", s => JSON.stringify(s["cwDraft_" + B].scores[0].slice(0, 2)) === "[[11,8],[null,null]]");
  });

  await check("phone: the date box fits its space, and long names show in full", async () => {
    await openPhone(B, "setup");
    const size = sel => p2.locator(sel).first().evaluate(e => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
    assert.deepEqual(await size("#matchDate"), await size("#level"));
    // iPhones ignore the page's box size while the box keeps its built-in look.
    assert.equal(await p2.locator("#matchDate").evaluate(e => getComputedStyle(e).appearance), "none");
    const name = p2.locator("#homePairs input").nth(1), old = await name.inputValue();
    await name.fill("Maximilian (Max) Long"); await name.blur();
    assert.ok(await name.evaluate(e => e.scrollWidth <= e.clientWidth), "a long name is cut off");
    if (process.env.SCREENSHOTS) await p2.screenshot({ path: process.env.SCREENSHOTS + "/date-and-long-name.png" });
    await name.fill(old); await name.blur();
    await p2.waitForTimeout(700);
  });

  await check("picking a player twice shows a warning", async () => {
    await openPhone(B, "setup");
    assert.ok(await p2.locator("#homePairs input").first().evaluate(e => e.getBoundingClientRect().top) < 480, "the first player box is too far down");
    const old = await p2.locator("#homePairs input").evaluateAll(l => l.map(e => e.value));
    await p2.locator("#homePairs input").nth(0).fill("Pat Twice");
    await p2.locator("#homePairs input").nth(3).fill("pat twice ");
    assert.match(await p2.textContent("#dupMsg"), /Pat Twice/);
    await p2.locator("#homePairs input").nth(0).fill(old[0]);
    await p2.locator("#homePairs input").nth(3).fill(old[3]);
    await p2.waitForTimeout(700);
  });

  await check("phone: buttons are big enough to tap", async () => {
    const small = [];
    const look = async where => small.push(...await p2.evaluate(w => [...document.querySelectorAll("button")].filter(b => b.offsetParent && b.getBoundingClientRect().height < 43.5).map(b => w + ": " + b.textContent.trim()), where));
    for (const t of ["setup", "scores", "roster", "saved"]) { await openPhone(A, t); await look(t); }
    await p2.click('.tab[data-tab="roster"]');
    for (const t of ["players", "team"]) { await p2.click(`[data-subtab="${t}"]`); await look(t); }
    await p2.click("#allTeamsBtn"); await look("teams");
    assert.deepEqual([...new Set(small)], []);
  });

  await check("scores in an imported file can't run code", async () => {
    await openPhone(B, "saved");
    const bad = '<img src=x onerror="window.hacked=1">';
    await p2.setInputFiles("#importMatchInput", { name: "m.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ homeTeam: "Bad", home: [], away: [], scores: Array(9).fill(Array(3).fill([bad, bad])) })) });
    await p2.getByText("Match imported").waitFor();
    await p2.locator("[data-toggle]").first().click();
    await p2.locator("[data-load]").first().click();
    await p2.evaluate(() => { window.print = () => {}; document.getElementById("printBtn").click(); });
    await p2.waitForTimeout(300);
    assert.equal(await p2.evaluate(() => window.hacked), undefined);
    assert.equal(await p2.locator("#savedMatchesBody img, #printRounds img").count(), 0);
  });

  await check("browser protections are on, and the passcode can be shown", async () => {
    const h = (await fetch(SITE + "/")).headers;
    assert.match(h.get("content-security-policy") || "", /frame-ancestors 'none'/);
    assert.equal(h.get("x-frame-options"), "DENY");
    assert.equal(h.get("x-content-type-options"), "nosniff");
    await p2.click("#cwChangePass");
    await p2.fill("#cwPass", "abc");
    await p2.check("#cwShow");
    assert.equal(await p2.getAttribute("#cwPass", "type"), "text");
    await p2.click("#cwGateCancel");
    assert.equal(await p2.getAttribute("#cwPass", "type"), "password");
  });

  await check("icons load, labels are readable, and screen readers hear what's selected", async () => {
    for (const [f, type] of [["icon.svg", "image/svg+xml"], ["icon-180.png", "image/png"], ["icon-512.png", "image/png"], ["manifest.webmanifest", "application/manifest+json"]]) {
      const res = await fetch(SITE + "/" + f);
      assert.equal(res.status, 200, f);
      assert.ok(res.headers.get("content-type").startsWith(type), f + " is sent as " + res.headers.get("content-type"));
    }
    const tiny = [];
    for (const t of ["setup", "scores", "roster", "saved"]) {
      await openPhone(A, t);
      assert.equal(await p2.locator('[role="tab"][aria-selected="true"]').getAttribute("data-tab"), t);
      tiny.push(...await p2.evaluate(() => [...document.querySelectorAll("#teamWorkspace *")].filter(e => e.offsetParent && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).map(e => e.className + ": " + e.textContent.trim().slice(0, 30))));
    }
    assert.deepEqual([...new Set(tiny)], []);
    await openPhone(A, "roster");
    const cell = p2.locator('.avail-btn[data-p="0"][data-w="2"]'), label = await cell.getAttribute("aria-label");
    await cell.click();
    assert.match(await cell.getAttribute("aria-label"), /: (Yes|No|Maybe|not set)$/);
    assert.notEqual(await cell.getAttribute("aria-label"), label);
    assert.ok(await cell.evaluate(e => e === document.activeElement), "the place in the grid was lost");
    await p2.waitForTimeout(700);
  });

  await check("switching teams with a box selected doesn't touch the other team", async () => {
    await open(B); await page.click('.tab[data-tab="scores"]');
    await page.fill(box(8, 0, 1), "");
    await page.waitForTimeout(700);
    const old = (await saved())["cwDraft_" + A];
    assert.notEqual(old.scores[8][0][1], null);
    await page.focus(box(8, 0, 1));
    await page.evaluate(id => { location.hash = "#team=" + id; }, A);
    await page.waitForTimeout(1000);
    assert.deepEqual((await saved())["cwDraft_" + A], old);
  });

  await check("ideas are shared, kept when two people add at once, and can be removed", async () => {
    const others = await saved(); delete others.cwIdeas_v1;
    await open(A); await openPhone(A, "setup");
    const bad = '<img src=x onerror="window.hacked=1"> Court lights';
    for (const [who, text] of [[page, bad], [p2, "Rides to away games"]]) { await who.click("#ideasBtn"); await who.fill("#ideaText", text); }
    for (const none of ["", "  "]) { await p2.fill("#ideaName", none); await p2.click('#ideasBackdrop button[type="submit"]'); }
    await p2.waitForTimeout(700);
    assert.equal((await saved()).cwIdeas_v1, undefined, "an idea was added without a name");
    await p2.fill("#ideaName", "Pat"); await page.fill("#ideaName", "Sam");
    await Promise.all([page, p2].map(w => w.click('#ideasBackdrop button[type="submit"]')));
    await settled("both ideas", s => s.cwIdeas_v1?.length === 2);
    assert.deepEqual((await saved()).cwIdeas_v1.map(i => [i.text, i.name]).sort(), [[bad, "Sam"], ["Rides to away games", "Pat"]].sort());
    await p2.click("#ideasClose");
    await openPhone(A, "setup");
    await p2.click("#ideasBtn");
    assert.equal(await p2.locator(".idea").count(), 2);
    assert.equal(await p2.locator(".idea img").count(), 0);
    if (process.env.SCREENSHOTS) await p2.screenshot({ path: join(process.env.SCREENSHOTS, "ideas.png") });
    await p2.locator(".idea", { hasText: "Court lights" }).locator("button").click(); // the phone says yes to questions by now
    await settled("removed idea", s => s.cwIdeas_v1.length === 1 && s.cwIdeas_v1[0].name === "Pat");
    await p2.fill("#ideaText", "half typed"); await p2.click("#ideasClose"); await p2.click("#ideasBtn");
    assert.equal(await p2.inputValue("#ideaText"), "half typed");
    await p2.click("#ideasClose"); await page.click("#ideasClose");
    const now = await saved(); delete now.cwIdeas_v1;
    for (const k of new Set([...Object.keys(now), ...Object.keys(others)])) assert.deepEqual(now[k], others[k], "adding ideas changed " + k);
  });

  await check("home-screen steps open on the phone being used", async () => {
    for (const [ua, phone] of [["Mozilla/5.0 (Linux; Android 16) Chrome/140 Mobile", "android"], ["Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) Safari", "ios"]]) {
      await p2.evaluate(v => Object.defineProperty(navigator, "userAgent", { value: v, configurable: true }), ua);
      await p2.click("#addHomeBtn");
      assert.equal(await p2.locator(".home-steps").first().getAttribute("data-phone"), phone);
      assert.deepEqual(await p2.locator(".home-steps[open]").evaluateAll(l => l.map(d => d.dataset.phone)), [phone]);
      if (process.env.SCREENSHOTS) await p2.screenshot({ path: join(process.env.SCREENSHOTS, `home-${phone}.png`) });
      await p2.click("#homeHelpClose");
      assert.ok(await p2.locator("#homeHelp").isHidden());
    }
    if (process.env.SCREENSHOTS) await p2.locator("footer").screenshot({ path: join(process.env.SCREENSHOTS, "footer.png") });
  });

  await check("doesn't ask the server for news while the screen is off", async () => {
    let asks = 0;
    p2.on("request", q => { if (q.url().endsWith("/api/versions")) asks++; });
    const look = async hidden => { asks = 0; await p2.evaluate(h => { Object.defineProperty(document, "hidden", { value: h, configurable: true }); window.dispatchEvent(new Event("focus")); }, hidden); await p2.waitForTimeout(400); return asks; };
    assert.equal(await look(true), 0);
    assert.equal(await look(false), 1);
  });

  await check("the page has no script errors", () => assert.deepEqual(errors, []));
  if (process.env.SCREENSHOTS) { await openPhone(A, "setup"); await shots(p2, process.env.SCREENSHOTS, () => openPhone(A, "roster")); }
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
