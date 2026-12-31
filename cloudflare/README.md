# Live site (Cloudflare)

The code behind https://cypresswoodspickleball.kevinmccreary6.workers.dev.

Merging a change to `api/` or `static/` into `main` publishes both parts to the live site (`.github/workflows/publish.yml`). Pull requests only run checks.

| Folder | Cloudflare Worker | What it does |
|---|---|---|
| `api/` | `cypresswoodspickleball` | The address people open. Handles the passcode and saved data (`/api/...`), and passes every other request to the static Worker. |
| `static/` | `cypresswoodspickleball-static` | Holds the page, `public/index.html`. The live site breaks without it. |

`api/schema.sql` is the database structure. The data, the passcode hash and the signing secret live only in the database and must never be committed.

The `index.html` in the repository root is only a "we've moved" page for the old GitHub Pages address. The live page is `static/public/index.html`.

## Publishing

- Needs the repository secret `CLOUDFLARE_API_TOKEN`: a Cloudflare token for this account with Workers Scripts edit access. Without it, publishing stops before changing anything.
- To undo a change, revert its pull request and merge the revert. For a faster fix, use Deployments > Rollback on the Worker in Cloudflare, then revert here too.
- Don't edit the Workers in the Cloudflare dashboard. The next publish would overwrite it.
- Publishing never changes the database.

## Before running or deploying by hand

- `api/wrangler.jsonc` points at the club's real database.
- When its database is empty, `api/worker.js` loads starter data from `SEED_URL`, an old version of `default-data.js`. For a test database, change `SEED_URL` first, or add a `seeded` row to `meta` so nothing is loaded.
