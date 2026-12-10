const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

// Все запросы к БД идут через параметры ($1, $2...) — защита от SQL-инъекций
module.exports = { query: (text, params) => pool.query(text, params), pool };
