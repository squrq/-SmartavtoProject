const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  max: Number(process.env.DB_POOL_MAX || 10),
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
  query_timeout: 10000,
});

pool.on('error', (error) => {
  console.error('Неожиданная ошибка свободного соединения с БД:', error.message);
});

// Все запросы к БД идут через параметры ($1, $2...) — защита от SQL-инъекций
module.exports = { query: (text, params) => pool.query(text, params), pool };
