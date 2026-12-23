# PropFirmsCheap Member Tracker

Free member Prop Firm Expense vs. Withdrawal Tracker for PropFirmsCheap.com.

Traders can create an account, log expenses and withdrawals for suggested or custom firm names, view a live Net P&L sheet, and download CSV or PDF reports.

## Local development

```bash
npm install
npm run dev
```

The app uses Postgres when `DATABASE_URL` is set. Locally, `npm run dev` stores data in `.pglite/`.

## Production build

```bash
npm ci
npm run build
npm start
```

`npm run build` runs the Next.js build, then applies `migrations/*.sql` when `DATABASE_URL` is set. `npm start` listens on `0.0.0.0` and uses `PORT` when the host provides it.

Production requires `DATABASE_URL`. Do not rely on local PGlite or SQLite files in production: those files are lost when the server restarts.

## Render

This repo includes `render.yaml`. Create a Blueprint from the repo, or create a Web Service plus Postgres with:

- Build command: `npm ci && npm run build`
- Start command: `npm start`
- Environment: `DATABASE_URL` from the Render Postgres instance

## Grok Build

The app declares Postgres in `cursor-app.json`. Publishing it on Grok Build provisions `DATABASE_URL` automatically.

Optional environment:

- `OWNER_EMAIL` defaults to `garagedaytrader@gmail.com`. That signed-in account can download member emails as CSV only after entering `OWNER_EXPORT_CODE`.
- `OWNER_EXPORT_CODE` is required for the member-email download. Generate or set it in Grok Build App Secrets or as a Render secret (`sync: false`). Never commit the value. The download stays locked if this secret is unset.
- `SIGNUP_WEBHOOK_SECRET` enables a signup notification POST. Set it in Grok Build App Secrets or as a Render secret (`sync: false`). Never commit the value.
- `SIGNUP_WEBHOOK_URL` defaults to the PropFirmsCheap signup automation webhook.
