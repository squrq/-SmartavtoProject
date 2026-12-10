const db = require('../config/db');

const brands = async () => (await db.query('SELECT id, name FROM brands ORDER BY name')).rows;
const bodyTypes = async () => (await db.query('SELECT id, name FROM body_types ORDER BY name')).rows;

// Агрегация + LEFT JOIN: количество и средняя цена по брендам
const stats = async () => (await db.query(
  `SELECT b.name AS brand, COUNT(c.id)::int AS cars_count,
          COALESCE(ROUND(AVG(c.price)), 0)::bigint AS avg_price
   FROM brands b LEFT JOIN cars c ON c.brand_id = b.id
   GROUP BY b.name ORDER BY cars_count DESC, b.name`)).rows;

module.exports = { brands, bodyTypes, stats };
