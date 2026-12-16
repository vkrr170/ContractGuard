# Vercel Deployment & Database Migration Workflow

ContractGuard runs on **Next.js 16**, **Prisma 7**, and **Neon PostgreSQL**.

## Automated Production Migration Pipeline

1. **Migration History (`prisma/migrations/`)**:
   - All PostgreSQL schema changes are tracked as versioned SQL migrations in `prisma/migrations/`.
   - `20261215000000_baseline_v1` captures the initial production schema (`User`, `Account`, `Session`, `VerificationToken`, `ContractReport`, `PaymentReceipt`, `UsedNonce`).
   - `20261216000000_lifecycle_platform_v2` adds all ContractGuard Decision-Support tables and additive columns safely using `IF NOT EXISTS` without touching existing rows.
2. **Build-Time Migration Runner (`scripts/db-migrate.mjs`)**:
   - `npm run build` automatically runs `node scripts/db-migrate.mjs && prisma generate && next build --webpack`.
   - On Vercel (`VERCEL=1`), `DATABASE_URL` is mandatory (build fails closed if missing).
   - `scripts/resolve-db-url.mjs` selects `DATABASE_URL_UNPOOLED` / `POSTGRES_URL_NON_POOLING` only when it targets the exact same host cluster, database, and user as `DATABASE_URL`.
   - If an existing database has v1 tables without `_prisma_migrations`, the script automatically baselines `20261215000000_baseline_v1` via `prisma migrate resolve --applied` (preventing `P3005`) and then executes `prisma migrate deploy`.
   - After migrating, the script verifies all 15 application tables, `_prisma_migrations`, and v2 columns exist and confirms preserved pre-existing row counts.
3. **Production Schema Health Endpoint**:
   - `GET /api/health/db` verifies live Prisma connectivity across all 11 core models and returns HTTP `200` (`{ ok: true, schemaSynchronized: true, modelsVerified: 11 }`).

## Future Schema Changes (Developer Workflow)

Whenever modifying `prisma/schema.prisma`:

1. Create a migration locally against your development database:
   ```bash
   npx prisma migrate dev --name describe_your_change
   ```
2. Verify `prisma/migrations/` is committed alongside `prisma/schema.prisma` (never rely on `prisma db push` in production).
3. Push to `main` — Vercel's build step (`npm run build`) automatically runs `prisma migrate deploy` before `next build --webpack`.
4. Verify `/api/health/db` returns `200 OK` after deployment.

## Required Vercel Environment Variables

- `DATABASE_URL` (and optional matching `DATABASE_URL_UNPOOLED` / `POSTGRES_URL_NON_POOLING`)
- `AUTH_SECRET`
- `AUTH_GOOGLE_ID` & `AUTH_GOOGLE_SECRET` (Google OAuth redirect URI: `https://<your-domain>/api/auth/callback/google`)
- `GEMINI_API_KEY`
