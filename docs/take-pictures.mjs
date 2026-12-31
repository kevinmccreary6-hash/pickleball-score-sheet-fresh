// Retakes the app pictures in the README, with made-up players, from a copy of the site on this computer.
// Never touches the live site. After the app's look changes, run this from the main folder of the repo:
//   (cd cloudflare && npm ci) && node docs/take-pictures.mjs
// In Claude's cloud sessions, put CHROMIUM_PATH=/opt/pw-browsers/chromium before "node".
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { sample, sampleSql } from "../cloudflare/preview/sample-sql.mjs";

const root = fileURLToPath(new URL("../cloudflare/", import.meta.url));
const out = fileURLToPath(new URL("./images/", import.meta.url));
const { chromium } = createRequire(root)("playwright-core");
const wrangler = join(root, "node_modules/.bin/wrangler");
const PORT = process.env.PORT || "8798", SITE = `http://localhost:${PORT}`, PASSCODE = "local-pictures-only";
const tmp = mkdtempSync(join(tmpdir(), "pickleball-pictures-"));
const local = ["-c", "preview/wrangler.jsonc", "--persist-to", tmp];
const env = { ...process.env, WRANGLER_SEND_METRICS: "false", CLOUDFLARE_API_TOKEN: "" };

// A half-played match, so the pictures aren't empty.
const team = sample.teams[0], players = sample.data[team.id].roster;
const draft = {
  ...sample.data[team.id].draft, matchDate: "2027-01-12", homeTeam: team.name, awayTeam: "Sample Visitors",
  home: players.slice(0, 6).map(p => `${p.first} ${p.last}`), away: ["A", "B", "C", "D", "E", "F"].map(x => "Visitor " + x),
  scores: Array.from({ length: 9 }, (_, m) => m < 5 ? [m % 2 ? [7, 11] : [11, 6], [11, 8], [null, null]] : [[null, null], [null, null], [null, null]])
};
const YN = ["Y", "Y", "N", "Y", "M", "Y", "", "Y"];
const roster = players.map((p, i) => ({ ...p, avail: p.avail.map((_, w) => YN[(i * 3 + w * 5 + (i * w) % 3) % YN.length]) }));

let server, browser;
try {
  execFileSync(process.execPath, ["preview/build.mjs"], { cwd: root });
  writeFileSync(join(tmp, "sample.sql"), sampleSql());
  execFileSync(wrangler, ["d1", "execute", "DB", "--local", "--yes", "--file", join(tmp, "sample.sql"), ...local], { cwd: root, env, stdio: "pipe" });
  server = spawn(wrangler, ["dev", "--local", "--port", PORT, "--show-interactive-dev-session=false", ...local], { cwd: root, env, detached: true, stdio: "ignore" });
  for (let i = 0; ; i++) {
    if (i > 120) throw new Error("The local copy did not start.");
    try { if ((await fetch(SITE + "/api/status")).ok) break; } catch {}
    await new Promise(r => setTimeout(r, 500));
  }
  const send = (path, method, body, cookie = "") => fetch(SITE + path, { method, headers: { "content-type": "application/json", cookie }, body: JSON.stringify(body) });
  const cookie = (await send("/api/setup", "POST", { passcode: PASSCODE })).headers.get("set-cookie").split(";")[0];
  const { items } = await (await fetch(SITE + "/api/state", { headers: { cookie } })).json();
  for (const [key, value] of [["cwDraft_" + team.id, draft], ["cwRoster_" + team.id, roster]]) {
    const r = await send("/api/kv/" + key, "PUT", { value: JSON.stringify(value), base: items[key].ver }, cookie);
    if (!r.ok) throw new Error(`Could not fill in ${key}: ${r.status}`);
  }

  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: "chrome" });
  const phone = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await phone.newPage();
  await p.goto(SITE);
  await p.fill("#cwPass", PASSCODE);
  await p.click("#cwGateBtn");
  await p.locator(".team-card").first().waitFor();
  const shot = async name => {
    await p.addStyleTag({ content: "#previewLabel{display:none!important}" });
    await p.waitForTimeout(400);
    await p.screenshot({ path: join(out, name + ".png") });
    console.log("docs/images/" + name + ".png");
  };
  await shot("teams");
  for (const [tab, name] of [["roster", "availability"], ["setup", "lineup"], ["scores", "scores"]]) {
    await p.goto(SITE + "/#team=" + team.id);
    await p.reload();
    await p.locator("#teamWorkspace").waitFor();
    await p.click(`.tab[data-tab="${tab}"]`);
    if (tab === "roster") await p.locator(".player-table-wrap").evaluate(e => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 60));
    await shot(name);
  }
  await p.click("#addHomeBtn");
  await p.locator("#homeHelpList details").first().evaluate(e => { e.open = true; });
  await shot("home-screen");
  await p.click("#homeHelpClose");
  await p.click("#ideasBtn");
  for (const [idea, name] of [["Show who still owes a yes or no for this week", "Blake Sample"], ["Bigger numbers on the score sheet", "Casey Sample"]]) {
    await p.fill("#ideaText", idea);
    await p.fill("#ideaName", name);
    await p.click('#ideasBackdrop button[type="submit"]');
  }
  await p.locator(".toast.show").waitFor({ state: "detached" });
  await p.fill("#ideaName", "");
  await p.locator("#ideasTitle").evaluate(e => { e.scrollIntoView(); document.activeElement.blur(); });
  await shot("ideas");
} finally {
  await browser?.close();
  if (server?.pid) try { process.kill(-server.pid, "SIGTERM"); } catch {}
  await new Promise(r => setTimeout(r, 500));
  rmSync(tmp, { recursive: true, force: true, maxRetries: 3 });
}
