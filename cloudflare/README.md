# Live site (Cloudflare)

The code behind https://cypresswoodspickleball.kevinmccreary6.workers.dev.

Merging a change to `api/` or `static/` into `main` publishes both parts to the live site (`.github/workflows/publish.yml`). Pull requests run checks and go to the preview site instead.

| Folder | Cloudflare Worker | What it does |
|---|---|---|
| `api/` | `cypresswoodspickleball` | The address people open. Handles the passcode and saved data (`/api/...`), and passes every other request to the static Worker. |
| `static/` | `cypresswoodspickleball-static` | Holds the page, `public/index.html`. The live site breaks without it. |
| `preview/` | `cypresswoodspickleball-preview` | The practice copy: same page and server code, made-up players, its own database. |
| `checks/` | none | Automatic checks that use a local copy of the site like a club member would. |

`api/schema.sql` is the database structure. The data, the passcode hash and the signing secret live only in the database and must never be committed.

The `index.html` in the repository root is only a "we've moved" page for the old GitHub Pages address. The live page is `static/public/index.html`.

## Preview

https://cypresswoodspickleball-preview.kevinmccreary6.workers.dev shows the newest version pushed to any open pull request. A brown bar at the bottom says which one. It has its own passcode, which is not in this public repo.

- What people type there stays until it is reset. `npm run -s sample-sql` prints the SQL that puts the made-up players back. Run it only on the database `cypresswoodspickleball-preview`.
- The preview database needs its `seeded` row in `meta`. Without it, `api/worker.js` would load its own starter data over the made-up players (see the end of this file).

## Checks

In this folder: `npm ci`, then `npm run check`. It needs Chrome, or `CHROMIUM_PATH` set to a Chromium program. It uses nothing online and no real data.

## Publishing

- Needs the repository secret `CLOUDFLARE_API_TOKEN`: a Cloudflare token for this account with Workers Scripts edit access. Without it, publishing stops before changing anything.
- To undo a change, revert its pull request and merge the revert. For a faster fix, use Deployments > Rollback on the Worker in Cloudflare, then revert here too.
- Don't edit the Workers in the Cloudflare dashboard. The next publish would overwrite it.
- Publishing never changes the database.

## Before running or deploying by hand

- `api/wrangler.jsonc` points at the club's real database.
- When its database is empty, `api/worker.js` loads starter data from `SEED_URL`, an old version of `default-data.js`. For a test database, change `SEED_URL` first, or add a `seeded` row to `meta` so nothing is loaded.
