# Vercel deployment

The production branch uses PostgreSQL, not the local SQLite file. The master branch was left unchanged. Create a Neon PostgreSQL database (or another managed PostgreSQL database) and connect it to the Vercel project. Set DATABASE_URL, AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET and GEMINI_API_KEY in Vercel. Configure Google OAuth's authorized redirect URI as https://contractguard-vamshi-95b9.vercel.app/api/auth/callback/google (or the actual production domain).

Use Node.js 22. Run npm install to refresh the lockfile, then npm run db:setup against the new database to create the tables. This does not transfer existing SQLite data. Do not run destructive schema changes on an existing production database. Generate a fresh auth secret securely, e.g. openssl rand -base64 32.

Build with npm run build. Verify login, contract analysis, report history and testnet payment before opening production access.
