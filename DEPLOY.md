# Deploying Force Finance (Turso + Vercel)

The app runs on **Vercel** and keeps its data in a **Turso** database (SQLite in the cloud).
Locally it still uses the `sqlite.db` file, which is no longer committed to git.

## 1. Create the Turso database

1. Sign up at <https://turso.tech> and create a database (pick the region closest to India, e.g. Mumbai if offered).
2. In the database page, copy its **URL** (`libsql://...turso.io`) and create an **auth token**.

## 2. Copy your current data into Turso (one time)

On the computer that has the up-to-date `sqlite.db`:

1. Add to `.env`:
   ```
   TURSO_DATABASE_URL=libsql://...turso.io
   TURSO_AUTH_TOKEN=...
   ```
2. Run `npm run db:copy-to-turso`
   It copies every venue, ground, user, booking and payment, then checks that every table has the same
   number of rows. It refuses to run if the Turso database is not empty.

After this, Turso holds the live data. Do not keep using `sqlite.db` for real bookings.

## 3. Deploy on Vercel

1. Sign up at <https://vercel.com> with GitHub and **Import** the `force-finance` repository.
2. Under **Environment Variables** add the ones below.
   If the database was created through **Vercel's Turso integration**, Vercel already has
   `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`; the app uses those automatically, so you only
   need to add `JWT_SECRET` and `USER_ADMIN_API_KEY`.

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the Turso URL (`libsql://...turso.io`) |
   | `DATABASE_AUTH_TOKEN` | the Turso auth token |
   | `JWT_SECRET` | a new long random string (not the one in your local `.env`) |
   | `USER_ADMIN_API_KEY` | another long random string |

3. Click **Deploy**. Every push to `main` deploys again automatically.

Generate a random string with: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`

## Notes

- HTTPS is required for logins in production; Vercel provides it automatically.
- Vercel's free **Hobby** plan is for non-commercial use; a business may need the **Pro** plan.
- Backups: Turso keeps point-in-time history; check your plan's retention in the Turso dashboard.
- Schema changes later: run `npm run db:push` with `DATABASE_URL`/`DATABASE_AUTH_TOKEN` pointing at Turso.
