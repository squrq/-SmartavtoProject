const db = require('../config/db');

const findByEmail = async (email) =>
  (await db.query('SELECT * FROM users WHERE email = $1', [email])).rows[0];

const findByLogin = async (identifier) => {
  const value = String(identifier).trim();
  if (value.includes('@')) return findByEmail(value.toLowerCase());
  const phone = value.replace(/\D/g, '');
  return (await db.query('SELECT * FROM users WHERE phone = $1', [phone])).rows[0];
};

const findById = async (id) =>
  (await db.query(
    'SELECT id, full_name, email, phone, role, created_at FROM users WHERE id = $1', [id])).rows[0];

const findByPhone = async (phone) =>
  (await db.query(
    `SELECT id, full_name, email, phone, role, created_at
     FROM users WHERE phone = $1 ORDER BY id LIMIT 20`, [phone])).rows;

const create = async ({ full_name, email, phone, password_hash, role = 'user' }) =>
  (await db.query(
    `INSERT INTO users (full_name, email, phone, password_hash, role)
     VALUES ($1,$2,$3,$4,$5)
     RETURNING id, full_name, email, phone, role, created_at`,
    [full_name, email, phone, password_hash, role])).rows[0];

const updateProfile = async (id, { full_name, email, phone }) =>
  (await db.query(
    `UPDATE users SET full_name = $1, email = $2, phone = $3
     WHERE id = $4
     RETURNING id, full_name, email, phone, role, created_at`,
    [full_name, email, phone, id])).rows[0];

async function updateRole(id, role, actorId) {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [347201]);

    const target = (await client.query(
      'SELECT id, role FROM users WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!target) {
      await client.query('COMMIT');
      return { outcome: 'not_found' };
    }
    if (Number(actorId) === Number(id) && role !== 'admin') {
      await client.query('COMMIT');
      return { outcome: 'self_change' };
    }
    if (target.role === 'admin' && role !== 'admin') {
      const { rows: [{ count }] } = await client.query(
        "SELECT COUNT(*)::int AS count FROM users WHERE role = 'admin'");
      if (count <= 1) {
        await client.query('COMMIT');
        return { outcome: 'last_admin' };
      }
    }

    const user = (await client.query(
      `UPDATE users SET role = $1
       WHERE id = $2
       RETURNING id, full_name, email, phone, role, created_at`, [role, id])).rows[0];
    await client.query('COMMIT');
    return { outcome: 'updated', user };
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { /* connection may already be closed */ }
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { findByEmail, findByLogin, findById, findByPhone, create, updateProfile, updateRole };
