const db = require('../config/db');

const create = async (d) => {
  const values = [d.car_id ?? null, d.user_id ?? null, d.name, d.phone, d.email ?? null, d.type, d.message ?? null];
  if (!['purchase', 'consultation'].includes(d.type) || !d.user_id) {
    return (await db.query(
      `INSERT INTO requests (car_id, user_id, name, phone, email, type, message)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`, values)).rows[0];
  }

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1, $2)', [347203, d.user_id]);
    const existing = (await client.query(
      d.type === 'purchase'
        ? `SELECT id FROM requests
           WHERE user_id = $1 AND type = 'purchase' AND car_id IS NOT NULL
             AND status IN ('new', 'in_progress')
           ORDER BY created_at DESC, id DESC LIMIT 1`
        : `SELECT id FROM requests
           WHERE user_id = $1 AND type = 'consultation'
             AND car_id IS NOT DISTINCT FROM $2
             AND status IN ('new', 'in_progress')
           ORDER BY created_at DESC, id DESC LIMIT 1`,
      d.type === 'purchase' ? [d.user_id] : [d.user_id, d.car_id ?? null])).rows[0];
    if (existing) {
      await client.query('COMMIT');
      return {
        outcome: d.type === 'purchase' ? 'open_purchase_exists' : 'open_consultation_exists',
        request_id: existing.id,
      };
    }
    const created = (await client.query(
      `INSERT INTO requests (car_id, user_id, name, phone, email, type, message)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`, values)).rows[0];
    if (d.message) {
      await client.query(
        `INSERT INTO request_messages (request_id, sender_user_id, message)
         VALUES ($1, $2, $3)`, [created.id, d.user_id, d.message]);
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

const findAll = async (status, userId = null) => {
  const params = [];
  const conditions = [];
  if (status === 'active') conditions.push("r.status IN ('new', 'in_progress')");
  else if (status === 'closed') conditions.push("r.status IN ('done', 'rejected')");
  else if (status) { params.push(status); conditions.push(`r.status = $${params.length}`); }
  if (userId !== null) { params.push(userId); conditions.push(`r.user_id = $${params.length}`); }
  return (await db.query(
    `SELECT r.*, b.name || ' ' || c.model AS car,
            COALESCE(first_message.message, r.message) AS conversation_preview,
            assigned.full_name AS manager_name,
            (SELECT image.url FROM car_images image WHERE image.car_id = r.car_id
             ORDER BY image.is_main DESC, image.id LIMIT 1) AS car_image
     FROM requests r
     LEFT JOIN LATERAL (
       SELECT message FROM request_messages
       WHERE request_id = r.id ORDER BY created_at, id LIMIT 1
     ) first_message ON TRUE
     LEFT JOIN cars c ON c.id = r.car_id
     LEFT JOIN brands b ON b.id = c.brand_id
     LEFT JOIN users assigned ON assigned.id = r.assigned_operator_id
     ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''}
     ORDER BY r.created_at DESC`, params)).rows;
};

const findById = async (id) =>
  (await db.query('SELECT id, user_id, assigned_operator_id, status FROM requests WHERE id = $1', [id])).rows[0];

async function openSupport(user, message, newConversation = false) {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1, $2)', [347202, user.id]);
    let request = null;
    if (!newConversation) {
      request = (await client.query(
        `SELECT * FROM requests
         WHERE user_id = $1 AND type = 'support' AND status IN ('new', 'in_progress')
         ORDER BY id DESC LIMIT 1`, [user.id])).rows[0];
    }
    if (!request) {
      const { rows: [openCount] } = await client.query(
        `SELECT COUNT(*)::int AS count FROM requests
         WHERE user_id = $1 AND type = 'support' AND status IN ('new', 'in_progress')`, [user.id]);
      if (openCount.count >= 3) {
        await client.query('COMMIT');
        return { outcome: 'limit' };
      }
      request = (await client.query(
        `INSERT INTO requests (user_id, name, phone, email, type)
         VALUES ($1,$2,$3,$4,'support') RETURNING *`,
        [user.id, user.full_name, user.phone || '', user.email])).rows[0];
    }
    await client.query(
      'INSERT INTO request_messages (request_id, sender_user_id, message) VALUES ($1,$2,$3)',
      [request.id, user.id, message]);
    await client.query('COMMIT');
    return request;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { /* connection may already be closed */ }
    throw error;
  } finally {
    client.release();
  }
}

const assignOperator = async (id, operatorId) => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const request = (await client.query(
      'SELECT id, assigned_operator_id, status FROM requests WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!request) {
      await client.query('COMMIT');
      return { outcome: 'not_found' };
    }
    if (['done', 'rejected'].includes(request.status)) {
      await client.query('COMMIT');
      return { outcome: 'closed' };
    }
    if (request.assigned_operator_id && Number(request.assigned_operator_id) !== Number(operatorId)) {
      await client.query('COMMIT');
      return { outcome: 'assigned_to_other' };
    }
    const updated = (await client.query(
      `UPDATE requests
       SET assigned_operator_id = $2,
           status = CASE WHEN status = 'new' THEN 'in_progress' ELSE status END
       WHERE id = $1
       RETURNING *`, [id, operatorId])).rows[0];
    await client.query('COMMIT');
    return { outcome: 'assigned', request: updated };
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { /* connection may already be closed */ }
    throw error;
  } finally {
    client.release();
  }
};

const findMessages = async (id) =>
  (await db.query(
    `SELECT m.id, m.request_id, m.sender_user_id, m.message, m.created_at, m.read_at,
            u.full_name AS sender_name, u.role AS sender_role,
            (SELECT '/api/users/' || avatar.user_id::text || '/avatar?v=' ||
                    floor(EXTRACT(EPOCH FROM avatar.updated_at) * 1000)::bigint::text
             FROM user_avatars avatar WHERE avatar.user_id = u.id) AS sender_avatar
     FROM request_messages m
     LEFT JOIN users u ON u.id = m.sender_user_id
     WHERE m.request_id = $1 ORDER BY m.created_at ASC, m.id ASC`, [id])).rows;

const markMessagesRead = async (id, readerId) =>
  (await db.query(
    `UPDATE request_messages
     SET read_at = NOW()
     WHERE request_id = $1 AND sender_user_id IS DISTINCT FROM $2 AND read_at IS NULL
     RETURNING id`, [id, readerId])).rowCount;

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
        `UPDATE requests
         SET assigned_operator_id = COALESCE(assigned_operator_id, $1),
             status = CASE WHEN status = 'new' THEN 'in_progress' ELSE status END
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

module.exports = { create, findAll, findById, assignOperator, openSupport, findMessages, markMessagesRead, addMessage, updateStatus };
