const db = require('../config/db');

const findByEmail = async (email) =>
  (await db.query('SELECT * FROM users WHERE email = $1', [email])).rows[0];

const findById = async (id) =>
  (await db.query('SELECT id, full_name, email, role FROM users WHERE id = $1', [id])).rows[0];

const create = async ({ full_name, email, password_hash, role = 'user' }) =>
  (await db.query(
    `INSERT INTO users (full_name, email, password_hash, role) VALUES ($1,$2,$3,$4)
     RETURNING id, full_name, email, role`, [full_name, email, password_hash, role])).rows[0];

module.exports = { findByEmail, findById, create };
