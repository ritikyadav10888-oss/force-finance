This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## User account API

`POST /api/users` creates an `ADMIN`, `ACCOUNTANT`, or `STAFF` account. Account creation requires an admin bearer token configured in the server environment as `USER_ADMIN_API_KEY`; requests return `503` until this key is configured.

Send a JSON body with a `username` and a password between 8 and 72 characters. The `role` is optional and defaults to `STAFF`.

```http
POST /api/users
Authorization: Bearer <USER_ADMIN_API_KEY>
Content-Type: application/json

{
  "username": "jane",
  "password": "replace-with-a-secure-password",
  "role": "ACCOUNTANT"
}
```

The response contains the created user’s `id`, `username`, `role`, and `createdAt`. Passwords are stored as bcrypt hashes and are not included in the response.

## Create a user from the terminal

Run this from the project root. The script loads `DATABASE_URL` from `.env`, prompts for a username and role, and asks for the password without displaying it:

```bash
npm run user:create
```

Press Enter at the role prompt to use `STAFF`. Accepted roles are `ADMIN`, `STAFF`, and `ACCOUNTANT`. Create an admin account with this script to access `/admin`. The script rejects duplicate usernames and stores passwords as bcrypt hashes.

## Seed local demo data

Run this from the project root to add two sample turfs, grounds, demo users, and paid, partially paid, and unpaid bookings:

```bash
npm run db:seed
```

The script uses `DATABASE_URL` from `.env`, reuses its seed records when run again, and refuses to run when `NODE_ENV=production`. The demo accounts are `seed_admin`, `seed_staff_north`, `seed_staff_south`, and `seed_accountant`; their shared password is `Demo12345!`. Use a local development database only, and change these demo passwords before exposing the app.

## Admin turf management

Sign in as an `ADMIN` user to open `/admin`. The turf and ground creation pages list their existing records and let admins edit or delete them. Deleting a turf also deletes its grounds; affected bookings are retained with their turf and ground links cleared. Deleting a ground clears only its booking links. Admins can also assign unassigned platforms to a turf. When creating a staff user from `/admin/create-user`, admins must assign an unassigned turf as that user's managed turf. Staff login tokens include that turf ID, and staff booking lists, booking details, ground options, and booking actions are restricted to it. Staff accounts must sign in again to refresh an existing session after turf assignment.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
