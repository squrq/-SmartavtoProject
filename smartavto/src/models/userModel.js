const db = require('../config/db');

const avatarUrlFor = (userRef) => `(SELECT '/api/users/' || avatar.user_id::text || '/avatar?v=' ||
                                        floor(EXTRACT(EPOCH FROM avatar.updated_at) * 1000)::bigint::text
                                 FROM user_avatars avatar WHERE avatar.user_id = ${userRef}.id) AS avatar_url`;
const AVATAR_URL = avatarUrlFor('users');

const findByEmail = async (email) =>
  (await db.query(`SELECT users.*, ${AVATAR_URL} FROM users WHERE users.email = $1`, [email])).rows[0];

const findByLogin = async (identifier) => {
  const value = String(identifier).trim();
  if (value.includes('@')) return findByEmail(value.toLowerCase());
  const phone = value.replace(/\D/g, '');
  return (await db.query(
    `SELECT users.*, ${AVATAR_URL} FROM users WHERE users.phone = $1`, [phone])).rows[0];
};

const findById = async (id) =>
  (await db.query(
    `SELECT id, full_name, email, phone, role, is_blocked, created_at, ${AVATAR_URL}
     FROM users WHERE users.id = $1`, [id])).rows[0];

const findByPhone = async (phone) =>
  (await db.query(
    `SELECT id, full_name, email, phone, role, created_at
     FROM users WHERE regexp_replace(phone, '[^0-9]', '', 'g') = $1 ORDER BY id LIMIT 20`, [phone])).rows;

const searchByPhone = async (digits) =>
  (await db.query(
    `SELECT u.id, u.full_name, u.email, u.phone, ${avatarUrlFor('u')}, u.role, u.is_blocked, u.created_at,
            COUNT(r.id)::int AS requests_count
     FROM users u
     LEFT JOIN requests r ON r.user_id = u.id
     WHERE regexp_replace(u.phone, '[^0-9]', '', 'g') LIKE '%' || $1 || '%'
     GROUP BY u.id
     ORDER BY CASE WHEN regexp_replace(u.phone, '[^0-9]', '', 'g') = $1 THEN 0 ELSE 1 END,
              u.created_at DESC, u.id
     LIMIT 50`, [digits])).rows;

const findAdminDetails = async (id) => {
  const user = (await db.query(
    `SELECT id, full_name, email, phone, role, is_blocked, ${AVATAR_URL},
            blocked_at, blocked_by, block_reason, created_at
     FROM users WHERE id = $1`, [id])).rows[0];
  if (!user) return null;
  const requests = (await db.query(
    `SELECT id, type, status, message, car_id, created_at
     FROM requests WHERE user_id = $1
     ORDER BY created_at DESC, id DESC LIMIT 20`, [id])).rows;
  return { ...user, requests };
};

const create = async ({ full_name, email, phone, password_hash, role = 'user' }) =>
  (await db.query(
    `INSERT INTO users (full_name, email, phone, password_hash, role)
     VALUES ($1,$2,$3,$4,$5)
     RETURNING id, full_name, email, phone, role, created_at, NULL::text AS avatar_url`,
    [full_name, email, phone, password_hash, role])).rows[0];

const updateProfile = async (id, { full_name, email, phone }) => {
  const updated = (await db.query(
    `UPDATE users SET full_name = $1, email = $2, phone = $3
     WHERE id = $4 RETURNING id`, [full_name, email, phone, id])).rows[0];
  return updated ? findById(updated.id) : null;
};

async function updateRole(id, role, actorId) {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [347201]);

    const target = (await client.query(
      'SELECT id, role, is_blocked FROM users WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!target) {
      await client.query('COMMIT');
      return { outcome: 'not_found' };
    }
    if (Number(actorId) === Number(id) && role !== 'admin') {
      await client.query('COMMIT');
      return { outcome: 'self_change' };
    }
    if (target.role === 'admin' && role !== 'admin' && !target.is_blocked) {
      const { rows: [{ count }] } = await client.query(
        "SELECT COUNT(*)::int AS count FROM users WHERE role = 'admin' AND is_blocked = FALSE");
      if (count <= 1) {
        await client.query('COMMIT');
        return { outcome: 'last_admin' };
      }
    }

    const user = (await client.query(
      `UPDATE users SET role = $1
       WHERE id = $2
       RETURNING id, full_name, email, phone, role, is_blocked, created_at`, [role, id])).rows[0];
    await client.query('COMMIT');
    return { outcome: 'updated', user };
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { /* connection may already be closed */ }
    throw error;
  } finally {
    client.release();
  }
}

async function setBlocked(id, isBlocked, reason, actorId) {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [347201]);
    const target = (await client.query(
      'SELECT id, role, is_blocked FROM users WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!target) {
      await client.query('COMMIT');
      return { outcome: 'not_found' };
    }
    if (Number(actorId) === Number(id) && isBlocked) {
      await client.query('COMMIT');
      return { outcome: 'self_block' };
    }
    if (target.role === 'admin' && !target.is_blocked && isBlocked) {
      const { rows: [{ count }] } = await client.query(
        "SELECT COUNT(*)::int AS count FROM users WHERE role = 'admin' AND is_blocked = FALSE");
      if (count <= 1) {
        await client.query('COMMIT');
        return { outcome: 'last_admin' };
      }
    }
    const user = (await client.query(
      `UPDATE users
       SET is_blocked = $1,
           blocked_at = CASE WHEN $1 THEN NOW() ELSE NULL END,
           blocked_by = CASE WHEN $1 THEN $2 ELSE NULL END,
           block_reason = CASE WHEN $1 THEN NULLIF($3, '') ELSE NULL END
       WHERE id = $4
       RETURNING id, full_name, email, phone, role, is_blocked, blocked_at, blocked_by, block_reason, created_at`,
      [isBlocked, actorId, reason || '', id])).rows[0];
    await client.query('COMMIT');
    return { outcome: 'updated', user };
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { /* connection may already be closed */ }
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  findByEmail, findByLogin, findById, findByPhone, searchByPhone, findAdminDetails,
  create, updateProfile, updateRole, setBlocked,
};
