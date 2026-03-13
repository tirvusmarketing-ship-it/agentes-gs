export const validateSupabaseSessionPoolerDatabaseUrl = (databaseUrl: string): string[] => {
  const issues: string[] = [];
  let parsed: URL;

  try {
    parsed = new URL(databaseUrl);
  } catch {
    return ['DATABASE_URL invalida. Use um URL PostgreSQL valida.'];
  }

  if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
    issues.push('DATABASE_URL deve iniciar com postgresql:// ou postgres://.');
  }

  if (!parsed.hostname.endsWith('.pooler.supabase.com')) {
    issues.push(
      'DATABASE_URL deve apontar para o Supabase Session Pooler (*.pooler.supabase.com).',
    );
  }

  if (parsed.port !== '5432') {
    issues.push('DATABASE_URL deve usar a porta 5432 do Session Pooler.');
  }

  if (parsed.pathname !== '/postgres') {
    issues.push("DATABASE_URL deve usar o database '/postgres' (path /postgres).");
  }

  if (!parsed.searchParams.get('sslmode') || parsed.searchParams.get('sslmode') !== 'require') {
    issues.push('DATABASE_URL deve conter sslmode=require.');
  }

  if (!parsed.username || !parsed.username.includes('.')) {
    issues.push(
      'DATABASE_URL deve usar usuario no formato <DB_USER>.<PROJECT_REF> (ex.: prisma.<project_ref>).',
    );
  }

  return issues;
};
