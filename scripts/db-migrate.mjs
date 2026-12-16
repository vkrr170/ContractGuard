import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import pg from 'pg';
import { resolveMigrationDatabaseUrl } from './resolve-db-url.mjs';

const { Client } = pg;

function loadLocalEnvIfUnset() {
  for (const filename of ['.env.local', '.env']) {
    const filePath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

function runPrisma(command, env) {
  execSync(command, {
    stdio: 'inherit',
    env,
  });
}

async function getPublicTables(client) {
  const res = await client.query(`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
  `);
  return new Set(res.rows.map(r => r.table_name));
}

async function getTableColumns(client, tableName) {
  const res = await client.query(
    `
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = $1
  `,
    [tableName]
  );
  return new Set(res.rows.map(r => r.column_name));
}

async function countRowsSafe(client, tables, tableName) {
  if (!tables.has(tableName)) return null;
  const res = await client.query(`SELECT COUNT(*)::int AS cnt FROM "${tableName}"`);
  return res.rows[0]?.cnt ?? 0;
}

async function main() {
  loadLocalEnvIfUnset();

  const requireDb =
    process.argv.includes('--require-db') || process.env.VERCEL === '1';
  const migrationUrl = resolveMigrationDatabaseUrl(process.env);

  if (!migrationUrl) {
    if (requireDb) {
      console.error(
        '[db:migrate] ERROR: DATABASE_URL is not configured. Refusing to deploy without synchronizing the PostgreSQL schema.'
      );
      process.exit(1);
    }
    console.log(
      '[db:migrate] No DATABASE_URL set in local environment — skipping live DB migration for offline build.'
    );
    return;
  }

  let parsedHost = 'postgresql';
  try {
    parsedHost = new URL(migrationUrl).hostname;
  } catch {}
  console.log(`[db:migrate] Connecting to PostgreSQL host: ${parsedHost}`);

  const prismaEnv = { ...process.env, DATABASE_URL: migrationUrl };
  const client = new Client({ connectionString: migrationUrl });
  await client.connect();

  const preCounts = {};
  const preservedTables = ['User', 'Account', 'ContractReport', 'PaymentReceipt', 'UsedNonce'];

  try {
    const initialTables = await getPublicTables(client);

    for (const tbl of preservedTables) {
      preCounts[tbl] = await countRowsSafe(client, initialTables, tbl);
    }
    console.log(
      `[db:migrate] Pre-migration row counts: ${Object.entries(preCounts)
        .map(([k, v]) => `${k}=${v ?? 'N/A'}`)
        .join(', ')}`
    );

    if (initialTables.has('User') && !initialTables.has('_prisma_migrations')) {
      console.log(
        '[db:migrate] Existing v1 schema detected without _prisma_migrations. Baselining 20261215000000_baseline_v1 without altering data...'
      );
      runPrisma(
        'npx prisma migrate resolve --applied 20261215000000_baseline_v1',
        prismaEnv
      );
    }
  } finally {
    await client.end();
  }

  console.log('[db:migrate] Applying pending Prisma migrations (prisma migrate deploy)...');
  runPrisma('npx prisma migrate deploy', prismaEnv);

  console.log('[db:migrate] Checking migration status...');
  runPrisma('npx prisma migrate status', prismaEnv);

  // Post-migration verification gate
  const verifyClient = new Client({ connectionString: migrationUrl });
  await verifyClient.connect();
  try {
    const expectedTables = [
      '_prisma_migrations',
      'User',
      'Account',
      'Session',
      'VerificationToken',
      'ContractWorkspace',
      'ContractVersion',
      'ContractReport',
      'ContractComparison',
      'NegotiationPackage',
      'WorkspaceObligation',
      'TenderChecklistItem',
      'WorkspaceChatMessage',
      'PaymentSession',
      'PaymentReceipt',
      'UsedNonce',
    ];

    const finalTables = await getPublicTables(verifyClient);
    const missingTables = expectedTables.filter(t => !finalTables.has(t));
    if (missingTables.length > 0) {
      throw new Error(`Missing expected tables after migration: ${missingTables.join(', ')}`);
    }

    const userCols = await getTableColumns(verifyClient, 'User');
    for (const col of ['businessProfileJson', 'privacyPrefsJson']) {
      if (!userCols.has(col)) {
        throw new Error(`Missing column User.${col} after migration`);
      }
    }

    const reportCols = await getTableColumns(verifyClient, 'ContractReport');
    for (const col of [
      'workspaceId',
      'versionId',
      'schemaVersion',
      'reportType',
      'overallVerdict',
      'confidenceLevel',
      'contextJson',
      'textRetained',
      'isArchived',
    ]) {
      if (!reportCols.has(col)) {
        throw new Error(`Missing column ContractReport.${col} after migration`);
      }
    }

    const postCounts = {};
    for (const tbl of [...preservedTables, 'ContractWorkspace']) {
      postCounts[tbl] = await countRowsSafe(verifyClient, finalTables, tbl);
    }

    for (const tbl of preservedTables) {
      const before = preCounts[tbl];
      const after = postCounts[tbl];
      if (before !== null && after !== null && after < before) {
        throw new Error(
          `Data preservation check failed on ${tbl}: before=${before}, after=${after}`
        );
      }
    }

    console.log(
      `[db:migrate] Verified all ${expectedTables.length - 1} schema tables + _prisma_migrations and v2 columns. Row counts: ${Object.entries(postCounts)
        .map(([k, v]) => `${k}=${v}`)
        .join(', ')}`
    );
  } finally {
    await verifyClient.end();
  }
}

main().catch(err => {
  console.error('[db:migrate] FATAL:', err?.message || err);
  process.exit(1);
});
