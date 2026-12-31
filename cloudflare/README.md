# Live site (Cloudflare)

A copy of what runs at https://cypresswoodspickleball.kevinmccreary6.workers.dev, taken 2026-12-31.
Nothing here deploys automatically: changing these files does not change the live site.

| Folder | Cloudflare Worker | What it does |
|---|---|---|
| `api/` | `cypresswoodspickleball` | The address people open. Handles the passcode and saved data (`/api/...`), and passes every other request to the static Worker. |
| `static/` | `cypresswoodspickleball-static` | Holds the page, `public/index.html`. The live site breaks without it. |

`api/schema.sql` is the database structure. The data, the passcode hash and the signing secret live only in the database and must never be committed.

The `index.html` in the repository root is the older offline version that GitHub Pages publishes. It is not the live page.

## Before running or deploying

- `api/wrangler.jsonc` points at the club's real database.
- When its database is empty, `api/worker.js` loads starter data from `SEED_URL`, an old version of `default-data.js`. For a test database, change `SEED_URL` first, or add a `seeded` row to `meta` so nothing is loaded.
- Deploy `static/` before `api/` if both change.
