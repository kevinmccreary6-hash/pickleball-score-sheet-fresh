// Copies the live page into preview/public and adds a "PREVIEW" label, so nobody mistakes it for the club's site.
// PREVIEW_LABEL (optional) says which change is showing.
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const from = fileURLToPath(new URL("../static/public/", import.meta.url));
const to = fileURLToPath(new URL("./public/", import.meta.url));
const esc = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const label = esc((process.env.PREVIEW_LABEL || "").slice(0, 80));

rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });

const page = readFileSync(to + "index.html", "utf8");
const end = page.lastIndexOf("</body>");
if (end < 0 || !page.includes("<title>")) throw new Error("The page has no <title> or </body>, so the PREVIEW label can't be added.");
const banner = `<style>@media print{#previewLabel{display:none}}body:has(.modal-backdrop:not(.hidden)) #previewLabel{display:none}</style>
<div id="previewLabel" style="position:fixed;left:0;right:0;bottom:0;z-index:10000;pointer-events:none;background:#7a3e00;color:#fff;font:600 13px/1.4 system-ui,sans-serif;text-align:center;padding:5px 10px">PREVIEW · made-up players, not the club's site${label ? " · " + label : ""}</div>
`;
writeFileSync(to + "index.html", (page.slice(0, end) + banner + page.slice(end)).replace("<title>", "<title>PREVIEW · "));
