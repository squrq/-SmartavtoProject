const db = require('../config/db');

async function removeExpiredOrphans() {
  await db.query(`
    DELETE FROM car_photo_uploads AS photo
    WHERE photo.created_at < NOW() - INTERVAL '24 hours'
      AND NOT EXISTS (
        SELECT 1 FROM car_images AS image
        WHERE image.url = '/api/car-photos/' || photo.id::text
      )
  `);
}

async function create({ contentType, content }) {
  const { rows } = await db.query(
    'INSERT INTO car_photo_uploads (content_type, content) VALUES ($1, $2) RETURNING id',
    [contentType, content]);
  return rows[0].id;
}

async function findById(id) {
  const { rows } = await db.query(
    'SELECT content_type, content FROM car_photo_uploads WHERE id = $1', [id]);
  return rows[0] || null;
}

module.exports = { removeExpiredOrphans, create, findById };
