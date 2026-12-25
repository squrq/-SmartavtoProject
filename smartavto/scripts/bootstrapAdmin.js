require('dotenv').config();
const { pool } = require('../src/config/db');

async function bootstrapAdmin() {
  const digits = String(process.env.ADMIN_BOOTSTRAP_PHONE || '').replace(/\D/g, '');
  const email = String(process.env.ADMIN_BOOTSTRAP_EMAIL || '').trim().toLowerCase();
  if (!digits && !email) {
    console.log('Одноразовое назначение администратора пропущено');
    return;
  }
  if (digits && (digits.length < 10 || digits.length > 15)) {
    throw new Error('ADMIN_BOOTSTRAP_PHONE должен содержать от 10 до 15 цифр');
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('ADMIN_BOOTSTRAP_EMAIL должен быть корректным адресом email');
  }

  const users = [];
  if (digits) {
    const { rows: [user] } = await pool.query(
      `UPDATE users SET role = 'admin' WHERE phone = $1 RETURNING id, role`, [digits]);
    if (!user) throw new Error('Аккаунт для одноразового назначения администратора по телефону не найден');
    users.push(user);
  }
  if (email) {
    const { rows: [user] } = await pool.query(
      `UPDATE users SET role = 'admin' WHERE LOWER(email) = $1 RETURNING id, role`, [email]);
    if (!user) throw new Error('Аккаунт для одноразового назначения администратора по email не найден');
    users.push(user);
  }
  for (const user of users) {
    console.log('Учётной записи id=' + user.id + ' назначена роль администратора');
  }
}

bootstrapAdmin()
  .catch((error) => {
    console.error(`Не удалось назначить администратора: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
