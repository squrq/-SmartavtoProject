const db = require('../config/db');

async function save(userId, { contentType, content }) {
  await db.query(
    `INSERT INTO user_avatars (user_id, content_type, content)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id) DO UPDATE
       SET content_type = EXCLUDED.content_type,
           content = EXCLUDED.content,
           updated_at = NOW()`,
    [userId, contentType, content]);
}

async function findByUserId(userId) {
  const { rows } = await db.query(
    'SELECT content_type, content FROM user_avatars WHERE user_id = $1', [userId]);
  return rows[0] || null;
}

async function remove(userId) {
  const { rowCount } = await db.query('DELETE FROM user_avatars WHERE user_id = $1', [userId]);
  return rowCount > 0;
}

module.exports = { save, findByUserId, remove };
