import { defineConfig } from 'prisma/config';

function resolveCliDatabaseUrl(): string {
  const primary = (process.env.DATABASE_URL || '').trim();
  if (!primary) return '';
  const candidates = [
    process.env.DATABASE_URL_UNPOOLED,
    process.env.POSTGRES_URL_NON_POOLING,
    process.env.DIRECT_URL,
  ]
    .map(v => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean);

  try {
    const p = new URL(primary);
    const pHost = p.hostname.replace('-pooler.', '.');
    for (const c of candidates) {
      try {
        const cu = new URL(c);
        if (
          cu.hostname.replace('-pooler.', '.') === pHost &&
          cu.pathname === p.pathname &&
          cu.username === p.username
        ) {
          return c;
        }
      } catch {}
    }
  } catch {}

  return primary;
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: { url: resolveCliDatabaseUrl() },
});
