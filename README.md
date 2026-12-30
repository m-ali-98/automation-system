# سامانه مکاتبات اداری (Administrative Correspondence System)

Persian-first correspondence system: Next.js App Router backend and single-page UI, SQLite storage.

## Running

```bash
npm install
npm run dev      # development server on http://0.0.0.0:3000
npm run build    # production build
npm run start    # production server on http://0.0.0.0:3000
npm test         # lifecycle, signature and calendar tests
```

Default accounts (seeded on first start, change before production use):
`admin` / `admin123`, `secretariat` / `secretariat123`, `manager` / `manager123`.

## Layout

- `app/api/[...path]/route.js` — every API request is dispatched through `server/app.js`.
- `app/route.js`, `app/[...slug]/route.js` — serve the SPA shell (`public/index.html`).
- `server/app.js` — mounts the domain routers under `/api`.
- `server/http/` — small router, request and response adapters built on Web `Request` / `Response`.
- `server/routes/` — endpoint modules; `server/services/` and `server/repo/` — business logic and SQL.
- `public/` — static assets: `index.html`, `global.css`, `app/main.js`, `app/core/utils/jalali.js`.
- `data/` — SQLite database, uploads and signing keys (git-ignored). Override with `DB_PATH`, `UPLOAD_DIR`, `KEYS_DIR`.

## Calendar

Letters store UTC timestamps. Display and numbering use the Jalali calendar in `Asia/Tehran`.
