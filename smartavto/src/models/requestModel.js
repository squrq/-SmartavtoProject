const db = require('../config/db');

const create = async (d) =>
  (await db.query(
    `INSERT INTO requests (car_id, user_id, name, phone, email, type, message)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [d.car_id ?? null, d.user_id ?? null, d.name, d.phone, d.email ?? null, d.type, d.message ?? null])).rows[0];

const findAll = async (status) => {
  const params = [];
  let where = '';
  if (status) { params.push(status); where = 'WHERE r.status = $1'; }
  return (await db.query(
    `SELECT r.*, b.name || ' ' || c.model AS car
     FROM requests r
     LEFT JOIN cars c ON c.id = r.car_id
     LEFT JOIN brands b ON b.id = c.brand_id
     ${where} ORDER BY r.created_at DESC`, params)).rows;
};

const updateStatus = async (id, status) =>
  (await db.query('UPDATE requests SET status = $1 WHERE id = $2 RETURNING *', [status, id])).rows[0];

module.exports = { create, findAll, updateStatus };
