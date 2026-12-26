require('dotenv').config();
const { pool } = require('../src/config/db');
const catalog = require('../db/catalog.json');

async function seedCatalog() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [247393]);
    const { rowCount } = await client.query(
      'SELECT 1 FROM catalog_seed_runs WHERE name = $1', ['catalog-50-v1']);
    if (rowCount) {
      await client.query('COMMIT');
      return;
    }
    for (const car of catalog) {
      await client.query('INSERT INTO brands (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [car.brand]);
      await client.query('INSERT INTO body_types (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [car.body]);
      const { rows: [brand] } = await client.query('SELECT id FROM brands WHERE name = $1', [car.brand]);
      const { rows: [body] } = await client.query('SELECT id FROM body_types WHERE name = $1', [car.body]);
      const { rows: [existing] } = await client.query(
        'SELECT id FROM cars WHERE brand_id = $1 AND model = $2 ORDER BY id LIMIT 1', [brand.id, car.model]);
      let id = existing?.id;
      if (!id) {
        const { rows: [created] } = await client.query(
          `INSERT INTO cars (brand_id, body_type_id, model, year, price, engine_volume, horsepower,
            fuel, transmission, mileage, description, vehicle_condition)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'automatic',$9,$10,$11) RETURNING id`,
          [brand.id, body.id, car.model, car.year, car.price, car.engine, car.horsepower,
            car.fuel, car.mileage, car.description, car.condition]);
        id = created.id;
      }
      await client.query(
        "UPDATE car_images SET url = $1 WHERE car_id = $2 AND url LIKE '/img/cars/%.svg'", [car.photo, id]);
      await client.query(
        'INSERT INTO car_images (car_id, url, is_main) SELECT $1, $2, TRUE WHERE NOT EXISTS (SELECT 1 FROM car_images WHERE car_id = $1)',
        [id, car.photo]);
    }
    await client.query('INSERT INTO catalog_seed_runs (name) VALUES ($1)', ['catalog-50-v1']);
    await client.query('COMMIT');
    console.log('Каталог из 50 моделей подготовлен');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

seedCatalog().catch(error => { console.error(error.message); process.exitCode = 1; });
