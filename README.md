# LocksAll

LocksAll is a Next.js prototype for centralized card lock and recovery workflows. It includes a marketing homepage, database-backed account signup/signin, password reset, early-access acknowledgements, and an authenticated prototype dashboard.

## Local Setup

Install dependencies:

```bash
npm install
```

Create `.env.local` from `.env.example` and set:

```bash
DATABASE_URL="postgresql://USER:PASSWORD@HOST:PORT/DATABASE?sslmode=require"
NEXTAUTH_SECRET="replace-with-a-long-random-secret"
NEXTAUTH_URL="http://localhost:3000"
```

Create the database tables:

```bash
npm run db:push
```

Run the app:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Vercel Setup

Add these environment variables in Vercel before using signup, signin, early access, password reset, or the prototype dashboard:

- `DATABASE_URL`
- `NEXTAUTH_SECRET`
- `NEXTAUTH_URL`, usually your deployed app URL

For real emails, also add SMTP settings:

- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_SECURE`, usually `false` for port 587 or `true` for port 465
- `SMTP_USER`
- `SMTP_PASSWORD`
- `EMAIL_FROM`, for example `LocksAll <no-reply@yourdomain.com>`

The same email setup powers password reset emails and early-access acknowledgement emails.

Vercel runs `npm run build` for preview and production deployments. It generates Prisma Client without modifying the database. This keeps a preview branch from changing the schema used by another deployment.

For a new database or a schema change, review the schema and run `npm run db:deploy` separately with `DATABASE_URL` set to the intended database before release. Use separate preview and production databases. If Prisma warns about data loss, reconcile the schemas before continuing.

On Vercel, password resets require working SMTP settings. Direct test reset links are available only in local development when SMTP is missing.

## Scripts

- `npm run dev` starts local development.
- `npm run build` generates Prisma Client and builds the app.
- `npm run lint` runs ESLint.
- `npm run db:push` syncs the Prisma schema to the database.
- `npm run db:deploy` syncs the schema only when `DATABASE_URL` is configured.
- `npm run db:studio` opens Prisma Studio.
