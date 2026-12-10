// Создаёт таблицы и заливает тестовые данные: npm run db:init
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../src/config/db');

(async () => {
  for (const f of ['schema.sql', 'seed.sql']) {
    await pool.query(fs.readFileSync(path.join(__dirname, '..', 'db', f), 'utf8'));
    console.log(`Выполнено: ${f}`);
  }
  await pool.end();
})().catch((e) => { console.error(e); process.exit(1); });
