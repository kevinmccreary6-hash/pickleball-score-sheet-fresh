// Prints the SQL that fills (or resets) the PREVIEW database with the made-up players in default-data.js.
// It replaces everything in "store", so never run it on the live database. The passcode is left alone.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const txt = readFileSync(new URL("../../default-data.js", import.meta.url), "utf8");
export const sample = JSON.parse(txt.slice(txt.indexOf("{"), txt.lastIndexOf("}") + 1));

// One finished match, so Saved Matches isn't empty.
const [team] = sample.teams;
const names = sample.data[team.id].roster.slice(0, 6).map(p => `${p.first} ${p.last}`);
const scores = Array.from({ length: 9 }, (_, i) => [i % 3 ? [11, 6] : [8, 11], [11, 9], [null, null]]);
sample.data[team.id].archive = [{
  id: "m_sample", savedAt: "2026-12-01T18:00:00.000Z", matchDate: "2026-12-01", level: "Men's 3.5",
  homeTeam: team.name, awayTeam: "Sample Visitors", home: names, away: ["Visitor A", "Visitor B", "Visitor C", "Visitor D", "Visitor E", "Visitor F"],
  scores, homePoints: 15, visitingPoints: 3
}];

export function sampleRows() {
  const rows = [["cwPickleballTeams_v1", sample.teams]];
  for (const { id } of sample.teams) {
    const d = sample.data[id];
    rows.push(["cwDraft_" + id, d.draft], ["cwRoster_" + id, d.roster], ["cwWeeks_" + id, d.weeks], ["cwWeekLocs_" + id, d.weekLocs], ["cwArchive_" + id, d.archive]);
  }
  return rows.map(([k, v]) => [k, JSON.stringify(v)]);
}

export function sampleSql() {
  const q = s => `'${s.replaceAll("'", "''")}'`;
  const ver = Math.floor(Date.now() / 1000); // always newer, so pages that are already open notice the reset
  return [
    readFileSync(new URL("../api/schema.sql", import.meta.url), "utf8").replace(/^--.*\n/gm, "").trim(),
    // Must stay: without a "seeded" row, worker.js loads its own starter data instead of these players.
    "INSERT OR IGNORE INTO meta(k,v) VALUES('seeded','made-up players');",
    "DELETE FROM store;",
    ...sampleRows().map(([k, v]) => `INSERT INTO store(key,value,ver,updated_at) VALUES(${q(k)},${q(v)},${ver},datetime('now'));`)
  ].join("\n") + "\n";
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.stdout.write(sampleSql());
