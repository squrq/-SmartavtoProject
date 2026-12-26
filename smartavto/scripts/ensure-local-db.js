require('dotenv').config({ quiet: true });
const { Client } = require('pg');

async function main() {
  const url = new URL(process.env.DATABASE_URL);
  const name = url.pathname.slice(1);
  if (url.hostname !== '127.0.0.1' || url.port !== '55432' || name !== 'smartavto') {
    throw new Error('Этот скрипт предназначен для локальной базы smartavto на порту 55432');
  }
  url.pathname = '/postgres';
  const client = new Client({ connectionString: url.toString() });
  await client.connect();
  try {
    const result = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (!result.rowCount) await client.query('CREATE DATABASE smartavto');
    console.log('Локальная база готова');
  } finally {
    await client.end();
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
