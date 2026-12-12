function getConfig(env = process.env) {
  const port = Number(env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT должен быть целым числом от 1 до 65535');
  }

  if (!env.DATABASE_URL) {
    throw new Error('Не задана обязательная переменная DATABASE_URL');
  }
  let databaseUrl;
  try {
    databaseUrl = new URL(env.DATABASE_URL);
  } catch {
    throw new Error('DATABASE_URL должен быть корректным URL PostgreSQL');
  }
  if (!['postgres:', 'postgresql:'].includes(databaseUrl.protocol)) {
    throw new Error('DATABASE_URL должен использовать схему postgres:// или postgresql://');
  }

  const jwtSecret = env.JWT_SECRET || '';
  if (jwtSecret.length < 32 || /change_me|replace_with/i.test(jwtSecret)) {
    throw new Error('JWT_SECRET должен содержать не менее 32 символов и быть заменён на случайный секрет');
  }

  if (env.DB_SSL && !['true', 'false'].includes(env.DB_SSL)) {
    throw new Error('DB_SSL должен быть true или false');
  }

  const dbPoolMax = Number(env.DB_POOL_MAX || 10);
  if (!Number.isInteger(dbPoolMax) || dbPoolMax < 1 || dbPoolMax > 50) {
    throw new Error('DB_POOL_MAX должен быть целым числом от 1 до 50');
  }

  return { port };
}

module.exports = { getConfig };
