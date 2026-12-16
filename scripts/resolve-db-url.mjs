/**
 * Resolves the PostgreSQL connection URL for Prisma Migrate CLI commands.
 * Prefers a matching non-pooled/direct Neon URL when it targets the exact same
 * database, host cluster, and user as primary DATABASE_URL; otherwise uses DATABASE_URL.
 */
export function resolveMigrationDatabaseUrl(env = process.env) {
  const primary = (env.DATABASE_URL || '').trim();
  if (!primary) return '';

  const candidates = [
    env.DATABASE_URL_UNPOOLED,
    env.POSTGRES_URL_NON_POOLING,
    env.DIRECT_URL,
  ]
    .map(v => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean);

  try {
    const primaryUrl = new URL(primary);
    const primaryBaseHost = primaryUrl.hostname.replace('-pooler.', '.');

    for (const candidate of candidates) {
      try {
        const candUrl = new URL(candidate);
        const candBaseHost = candUrl.hostname.replace('-pooler.', '.');
        if (
          candBaseHost === primaryBaseHost &&
          candUrl.pathname === primaryUrl.pathname &&
          candUrl.username === primaryUrl.username
        ) {
          return candidate;
        }
      } catch {
        // Ignore malformed candidate URL
      }
    }
  } catch {
    // Fallback to primary if URL constructor cannot parse
  }

  return primary;
}
