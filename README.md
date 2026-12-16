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

## Account security rollout

Use Node 20.9 or later. Set `NEXTAUTH_URL` to the exact HTTPS origin users open, or the exact HTTP localhost origin for development. Passkeys are scoped to that hostname. Preview and production must have separate databases, secrets and origins. A preview URL with a different host cannot manage credentials for the configured site.

Before enrollment, set a stable random `AUTHENTICATOR_KEY` of at least 32 bytes in the deployment secret store. Without it the app derives the encryption key from `NEXTAUTH_SECRET`. Changing the effective key without re-encrypting existing secrets will break authenticator verification. Protect and back up the key separately from the database.

For an existing database on the previous schema, apply the additive migration once from a trusted environment with the intended `DATABASE_URL` set.

```sh
npx prisma db execute --schema prisma/schema.prisma --file prisma/security.sql
```

For an empty database use the normal schema sync instead. The Vercel build does not migrate data. Coordinate the database change with deployment. Users with older session cookies will be asked to sign in again. Avoid serving older password-only builds against an enrolled database, since those builds do not enforce the second factor. Before the migration, existing password access remains available and the account security panel stays hidden.

Under **My account → Account security**, register a passkey, configure an authenticator with the displayed setup key, or end another session. Device labels come from the browser and may be inaccurate. Sessions expire after 30 days. A revoked session loses access on its next protected request.

Password sign-in requires a fresh authenticator code when enabled. Five failed codes pause verification for five minutes. Each of the eight recovery codes can be used once. Store them securely. Device-verified passkeys are a separate sign-in method. Password reset ends all sessions and removes passkeys while preserving two-step verification. Users who lose both their authenticator and recovery codes cannot recover password access through email alone.

Run the security test only against a disposable local database and a localhost server with the matching origin. Set `CHROMIUM_PATH` if Chromium is outside `/usr/bin/chromium`. To include password reset, configure local SMTP capture and set `LOCKSALL_TEST_MAIL` to the file where it writes the latest message.

```sh
LOCKSALL_TEST_LOCAL=1 NEXTAUTH_URL=http://localhost:3000 node --test tests/security.test.mjs
```

## Scripts

- `npm run dev` starts local development.
- `npm run build` generates Prisma Client and builds the app.
- `npm run lint` runs ESLint.
- `npm run db:push` syncs the Prisma schema to the database.
- `npm run db:deploy` syncs the schema only when `DATABASE_URL` is configured.
- `npm run db:studio` opens Prisma Studio.

## Practice drills

LocksAll only simulates bank responses. The homepage 3D control and replayable response timeline use local sample data. The 3D scene loads separately and falls back to a static illustration if WebGL 2 is unavailable. Users can pause motion or choose reduced motion in their system settings.

Sign in at `/prototype` and choose **Start a drill**. Select up to 12 test cards and rehearse a lost wallet, a stolen phone or a travel emergency. The dashboard shows simulated timeouts and lets users retry only missed responses. After the checklist, recovery unlocks only cards that this drill locked. Ending early leaves the current statuses in place. The five most recent reports can be replayed or downloaded as masked text.

`POST /api/prototype/incident` records versioned drill snapshots in the existing PostgreSQL audit log. Wallet actions share a per-user transaction lock. Duplicate start requests use a request ID and subsequent commands require the current revision. The mock bank calls are short and run inside the transaction. A real bank integration would need a separate durable job and reconciliation process.

### Local regression tests

Run the development server on port 3000 with a disposable local database. The integration tests create sample accounts and records. They cover concurrent submissions, conflicting updates, account isolation, preserved locks, recovery and early closure.

```sh
LOCKSALL_TEST_LOCAL=1 node --test tests/incident-api.test.mjs
```
