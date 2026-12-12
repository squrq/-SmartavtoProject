require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../src/config/db');

async function seed() {
  const client = await pool.connect();
  let lockAcquired = false;
  try {
    await client.query('SELECT pg_advisory_lock($1)', [247392]);
    lockAcquired = true;
    const { rows: [dataState] } = await client.query(`
      SELECT EXISTS (SELECT 1 FROM brands) AS has_brands,
             EXISTS (SELECT 1 FROM body_types) AS has_body_types,
             EXISTS (SELECT 1 FROM cars) AS has_cars
    `);
    if (dataState.has_brands || dataState.has_body_types || dataState.has_cars) {
      console.log('Демо-данные не загружены: справочники или каталог уже заполнены');
      return;
    }

    await client.query('BEGIN');
    try {
      const sql = fs.readFileSync(path.join(__dirname, '..', 'db', 'seed.sql'), 'utf8');
      await client.query(sql);
      await client.query('COMMIT');
      console.log('Загружены демонстрационные автомобили и справочники');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  } finally {
    try {
      if (lockAcquired) await client.query('SELECT pg_advisory_unlock($1)', [247392]);
    } finally {
      client.release();
      await pool.end();
    }
  }
}

seed().catch((error) => {
  console.error(`Ошибка загрузки демо-данных: ${error.message}`);
  process.exitCode = 1;
});
