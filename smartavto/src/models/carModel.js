const db = require('../config/db');

const BASE = `
  SELECT c.id, c.model, c.year, c.price, c.engine_volume, c.horsepower, c.fuel,
         c.transmission, c.mileage, c.color, c.description,
         c.brand_id, c.body_type_id,
         b.name AS brand, bt.name AS body_type,
         (SELECT i.url FROM car_images i WHERE i.car_id = c.id
            ORDER BY i.is_main DESC, i.id LIMIT 1) AS image
  FROM cars c
  JOIN brands b ON b.id = c.brand_id
  JOIN body_types bt ON bt.id = c.body_type_id`;

// Белый список сортировок — значения из запроса в SQL напрямую не попадают
const SORTS = {
  price_asc: 'c.price ASC',
  price_desc: 'c.price DESC',
  year_desc: 'c.year DESC',
  newest: 'c.created_at DESC',
};

async function findAll({ brand, body, minPrice, maxPrice, q, sort }) {
  const where = [];
  const params = [];
  const add = (sql, value) => { params.push(value); where.push(sql.replace('?', `$${params.length}`)); };

  if (brand !== undefined) add('c.brand_id = ?', brand);
  if (body !== undefined) add('c.body_type_id = ?', body);
  if (minPrice !== undefined) add('c.price >= ?', minPrice);
  if (maxPrice !== undefined) add('c.price <= ?', maxPrice);
  if (q) add("(b.name || ' ' || c.model) ILIKE ?", `%${q}%`);

  const sql = `${BASE} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
               ORDER BY ${SORTS[sort] || SORTS.newest}`;
  const { rows } = await db.query(sql, params);
  return rows;
}

async function findById(id) {
  const { rows } = await db.query(`${BASE} WHERE c.id = $1`, [id]);
  if (!rows[0]) return null;
  const images = await db.query(
    'SELECT id, url, is_main FROM car_images WHERE car_id = $1 ORDER BY is_main DESC, id', [id]);
  return { ...rows[0], images: images.rows };
}

async function create(d) {
  const { rows } = await db.query(
    `INSERT INTO cars (brand_id, body_type_id, model, year, price, engine_volume, horsepower,
                       fuel, transmission, mileage, color, description)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
    [d.brand_id, d.body_type_id, d.model, d.year, d.price, d.engine_volume ?? null,
     d.horsepower ?? null, d.fuel, d.transmission, d.mileage ?? 0, d.color ?? null, d.description ?? null]);
  return findById(rows[0].id);
}

async function update(id, d) {
  const { rowCount } = await db.query(
    `UPDATE cars SET brand_id=$1, body_type_id=$2, model=$3, year=$4, price=$5, engine_volume=$6,
            horsepower=$7, fuel=$8, transmission=$9, mileage=$10, color=$11, description=$12
     WHERE id=$13`,
    [d.brand_id, d.body_type_id, d.model, d.year, d.price, d.engine_volume ?? null,
     d.horsepower ?? null, d.fuel, d.transmission, d.mileage ?? 0, d.color ?? null, d.description ?? null, id]);
  return rowCount ? findById(id) : null;
}

async function remove(id) {
  const { rowCount } = await db.query('DELETE FROM cars WHERE id = $1', [id]);
  return rowCount > 0;
}

module.exports = { findAll, findById, create, update, remove };
