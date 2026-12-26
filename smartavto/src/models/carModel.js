const db = require('../config/db');

const BASE = `
  SELECT c.id, c.model, c.year, c.price, c.engine_volume, c.horsepower, c.fuel,
         c.transmission, c.mileage, c.color, c.description, c.trim,
         c.vehicle_condition AS condition, c.drive_type, c.doors, c.seats,
         c.torque_nm, c.fuel_consumption, c.range_km, c.acceleration_seconds,
         c.top_speed_kmh, c.warranty_months, c.brand_id, c.body_type_id,
         b.name AS brand, bt.name AS body_type,
         (SELECT i.url FROM car_images i WHERE i.car_id = c.id
            ORDER BY i.is_main DESC, i.id LIMIT 1) AS image
  FROM cars c
  JOIN brands b ON b.id = c.brand_id
  JOIN body_types bt ON bt.id = c.body_type_id`;

const SORTS = {
  price_asc: 'c.price ASC, c.created_at DESC',
  price_desc: 'c.price DESC, c.created_at DESC',
  year_asc: 'c.year ASC, c.price ASC',
  year_desc: 'c.year DESC, c.price ASC',
  mileage_asc: 'c.mileage ASC, c.price ASC',
  mileage_desc: 'c.mileage DESC, c.price ASC',
  horsepower_asc: 'c.horsepower ASC NULLS LAST, c.price ASC',
  horsepower_desc: 'c.horsepower DESC NULLS LAST, c.price ASC',
  newest: 'c.created_at DESC, c.id DESC',
};

function values(d) {
  return [
    d.brand_id, d.body_type_id, d.model, d.year, d.price,
    d.engine_volume ?? null, d.horsepower ?? null, d.fuel, d.transmission,
    d.mileage ?? 0, d.color ?? null, d.description ?? null, d.trim ?? null,
    d.condition ?? 'used', d.drive_type ?? null, d.doors ?? null, d.seats ?? null,
    d.torque_nm ?? null, d.fuel_consumption ?? null, d.range_km ?? null,
    d.acceleration_seconds ?? null, d.top_speed_kmh ?? null, d.warranty_months ?? null,
  ];
}

async function writeChildren(client, carId, d) {
  for (const [index, url] of (d.images || []).entries()) {
    await client.query(
      'INSERT INTO car_images (car_id, url, is_main) VALUES ($1, $2, $3)',
      [carId, url, index === 0]);
  }
  for (const [index, spec] of (d.specifications || []).entries()) {
    await client.query(
      'INSERT INTO car_specifications (car_id, name, value, sort_order) VALUES ($1, $2, $3, $4)',
      [carId, spec.name, spec.value, index]);
  }
}

async function inTransaction(work) {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { /* connection may already be closed */ }
    throw error;
  } finally {
    client.release();
  }
}

async function findAll({ brand, body, fuel, transmission, condition, drive_type,
  minPrice, maxPrice, minYear, maxYear, minMileage, maxMileage, q, sort }) {
  const where = [];
  const params = [];
  const add = (sql, value) => { params.push(value); where.push(sql.replace('?', `$${params.length}`)); };

  if (brand !== undefined) add('c.brand_id = ?', brand);
  if (body !== undefined) add('c.body_type_id = ?', body);
  if (fuel) add('c.fuel = ?', fuel);
  if (transmission) add('c.transmission = ?', transmission);
  if (condition) add('c.vehicle_condition = ?', condition);
  if (drive_type) add('c.drive_type = ?', drive_type);
  if (minPrice !== undefined) add('c.price >= ?', minPrice);
  if (maxPrice !== undefined) add('c.price <= ?', maxPrice);
  if (minYear !== undefined) add('c.year >= ?', minYear);
  if (maxYear !== undefined) add('c.year <= ?', maxYear);
  if (minMileage !== undefined) add('c.mileage >= ?', minMileage);
  if (maxMileage !== undefined) add('c.mileage <= ?', maxMileage);
  if (q) add("(b.name || ' ' || c.model) ILIKE ?", `%${q}%`);

  const sql = `${BASE} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
               ORDER BY ${SORTS[sort] || SORTS.newest}`;
  const { rows } = await db.query(sql, params);
  return rows;
}

async function findById(id) {
  const { rows } = await db.query(`${BASE} WHERE c.id = $1`, [id]);
  if (!rows[0]) return null;
  const [images, specifications] = await Promise.all([
    db.query('SELECT id, url, is_main FROM car_images WHERE car_id = $1 ORDER BY is_main DESC, id', [id]),
    db.query('SELECT id, name, value FROM car_specifications WHERE car_id = $1 ORDER BY sort_order, id', [id]),
  ]);
  return { ...rows[0], images: images.rows, specifications: specifications.rows };
}

async function create(d) {
  const carId = await inTransaction(async (client) => {
    const insert = values(d);
    const placeholders = insert.map((_, index) => `$${index + 1}`).join(', ');
    const { rows } = await client.query(
      `INSERT INTO cars (brand_id, body_type_id, model, year, price, engine_volume, horsepower,
                         fuel, transmission, mileage, color, description, trim, vehicle_condition,
                         drive_type, doors, seats, torque_nm, fuel_consumption, range_km,
                         acceleration_seconds, top_speed_kmh, warranty_months)
       VALUES (${placeholders}) RETURNING id`, insert);
    await writeChildren(client, rows[0].id, d);
    return rows[0].id;
  });
  return findById(carId);
}

async function update(id, d) {
  const updatedId = await inTransaction(async (client) => {
    const params = [...values(d), id];
    const { rows } = await client.query(
      `UPDATE cars SET brand_id=$1, body_type_id=$2, model=$3, year=$4, price=$5,
              engine_volume=$6, horsepower=$7, fuel=$8, transmission=$9, mileage=$10,
              color=$11, description=$12, trim=$13, vehicle_condition=$14, drive_type=$15,
              doors=$16, seats=$17, torque_nm=$18, fuel_consumption=$19, range_km=$20,
              acceleration_seconds=$21, top_speed_kmh=$22, warranty_months=$23
       WHERE id=$24 RETURNING id`, params);
    if (!rows[0]) return null;

    await client.query('DELETE FROM car_images WHERE car_id = $1', [id]);
    await client.query('DELETE FROM car_specifications WHERE car_id = $1', [id]);
    await writeChildren(client, id, d);
    return rows[0].id;
  });
  return updatedId ? findById(updatedId) : null;
}

async function remove(id) {
  const { rowCount } = await db.query('DELETE FROM cars WHERE id = $1', [id]);
  return rowCount > 0;
}

module.exports = { findAll, findById, create, update, remove };
