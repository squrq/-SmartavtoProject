const db = require('../config/db');

const create = async (d) =>
  (await db.query(
    `INSERT INTO requests (car_id, user_id, name, phone, email, type, message)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [d.car_id ?? null, d.user_id ?? null, d.name, d.phone, d.email ?? null, d.type, d.message ?? null])).rows[0];

const findAll = async (status, userId = null) => {
  const params = [];
  const conditions = [];
  if (status) { params.push(status); conditions.push(`r.status = $${params.length}`); }
  if (userId !== null) { params.push(userId); conditions.push(`r.user_id = $${params.length}`); }
  return (await db.query(
    `SELECT r.*, b.name || ' ' || c.model AS car
     FROM requests r
     LEFT JOIN cars c ON c.id = r.car_id
     LEFT JOIN brands b ON b.id = c.brand_id
     ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''}
     ORDER BY r.created_at DESC`, params)).rows;
};

const findById = async (id) =>
  (await db.query('SELECT id, user_id, assigned_operator_id FROM requests WHERE id = $1', [id])).rows[0];

const findMessages = async (id) =>
  (await db.query(
    `SELECT m.id, m.request_id, m.sender_user_id, m.message, m.created_at,
            u.full_name AS sender_name, u.role AS sender_role
     FROM request_messages m
     LEFT JOIN users u ON u.id = m.sender_user_id
     WHERE m.request_id = $1 ORDER BY m.created_at ASC, m.id ASC`, [id])).rows;

const addMessage = async (id, senderId, senderRole, message) => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [request] } = await client.query(
      'SELECT id FROM requests WHERE id = $1 FOR UPDATE', [id]);
    if (!request) {
      await client.query('ROLLBACK');
      return null;
    }
    const { rows: [created] } = await client.query(
      `INSERT INTO request_messages (request_id, sender_user_id, message)
       VALUES ($1, $2, $3)
       RETURNING id, request_id, sender_user_id, message, created_at`, [id, senderId, message]);
    if (senderRole === 'operator' || senderRole === 'admin') {
      await client.query(
        `UPDATE requests SET assigned_operator_id = COALESCE(assigned_operator_id, $1)
         WHERE id = $2`, [senderId, id]);
    }
    await client.query('COMMIT');
    return created;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { /* connection may already be closed */ }
    throw error;
  } finally {
    client.release();
  }
};

const updateStatus = async (id, status) =>
  (await db.query('UPDATE requests SET status = $1 WHERE id = $2 RETURNING *', [status, id])).rows[0];

module.exports = { create, findAll, findById, findMessages, addMessage, updateStatus };
