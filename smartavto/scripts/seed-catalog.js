require('dotenv').config();
const { pool } = require('../src/config/db');
const catalog = require('../db/catalog.json');
const legacyDescriptions = require('../db/catalog-v1-descriptions.json');

const seedName = 'catalog-50-v3';
const legacySeedOverrides = {
  'BMW|320i': { condition: 'used', mileage: 15000 },
  'Kia|Rio': { condition: 'used', mileage: 0 },
  'Tesla|Model 3': { condition: 'used', mileage: 8000 },
};

async function seedCatalog() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [247393]);
    const { rowCount } = await client.query(
      'SELECT 1 FROM catalog_seed_runs WHERE name = $1', [seedName]);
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

      const values = [
        brand.id, body.id, car.model, car.year, car.price, car.engine,
        car.horsepower, car.fuel, car.transmission, car.mileage, car.color,
        car.description, car.trim, car.condition, car.drive_type, car.doors,
        car.seats, car.torque_nm, car.fuel_consumption, car.range_km,
        car.acceleration_seconds, car.top_speed_kmh, car.warranty_months,
      ];
      const carKey = `${car.brand}|${car.model}`;
      const legacyDescription = legacyDescriptions[carKey] || null;
      const legacySeed = legacySeedOverrides[carKey] || car;

      if (id) {
        // Keep administrator edits, while replacing only the exact v1 demo descriptions.
        await client.query(
          `UPDATE cars SET
             engine_volume = COALESCE(engine_volume, $6),
             horsepower = COALESCE(horsepower, $7),
             color = COALESCE(color, $11),
             vehicle_condition = CASE
               WHEN $25::text IS NOT NULL AND vehicle_condition = $25 THEN $14
               ELSE vehicle_condition
             END,
             mileage = CASE WHEN $26::int IS NOT NULL AND mileage = $26 THEN $10 ELSE mileage END,
             description = CASE
               WHEN $27::text IS NOT NULL AND description = $27 THEN $12
               ELSE COALESCE(description, $12)
             END,
             trim = COALESCE(trim, $13),
             drive_type = COALESCE(drive_type, $15),
             doors = COALESCE(doors, $16),
             seats = COALESCE(seats, $17),
             torque_nm = COALESCE(torque_nm, $18),
             fuel_consumption = COALESCE(fuel_consumption, $19),
             range_km = COALESCE(range_km, $20),
             acceleration_seconds = COALESCE(acceleration_seconds, $21),
             top_speed_kmh = COALESCE(top_speed_kmh, $22),
             warranty_months = COALESCE(warranty_months, $23)
           WHERE id = $24`, [
            ...values.slice(0, 23), id, legacySeed.condition, legacySeed.mileage, legacyDescription,
          ]);
      } else {
        const { rows: [created] } = await client.query(
          `INSERT INTO cars (
             brand_id, body_type_id, model, year, price, engine_volume, horsepower,
             fuel, transmission, mileage, color, description, trim, vehicle_condition,
             drive_type, doors, seats, torque_nm, fuel_consumption, range_km,
             acceleration_seconds, top_speed_kmh, warranty_months
           ) VALUES (${values.map((_, index) => `$${index + 1}`).join(', ')}) RETURNING id`, values);
        id = created.id;
      }

      await client.query(
        `UPDATE car_images SET url = $1
         WHERE id = (SELECT id FROM car_images WHERE car_id = $2 ORDER BY is_main DESC, id LIMIT 1)
           AND url LIKE '/img/cars/%.svg'`, [car.photo, id]);
      await client.query(
        `INSERT INTO car_images (car_id, url, is_main)
         SELECT $1, $2, TRUE
         WHERE NOT EXISTS (SELECT 1 FROM car_images WHERE car_id = $1)`, [id, car.photo]);

      for (const [sortOrder, specification] of (car.specifications || []).entries()) {
        await client.query(
          `INSERT INTO car_specifications (car_id, name, value, sort_order)
           VALUES ($1, $2, $3, $4) ON CONFLICT (car_id, name) DO NOTHING`,
          [id, specification.name, specification.value, sortOrder]);
      }
    }
    await client.query('INSERT INTO catalog_seed_runs (name) VALUES ($1)', [seedName]);
    await client.query('COMMIT');
    console.log(`Каталог из ${catalog.length} моделей обновлён`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

seedCatalog().catch(error => { console.error(error.message); process.exitCode = 1; });
