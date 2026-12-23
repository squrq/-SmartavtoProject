require('dotenv').config();
const { pool } = require('../src/config/db');

async function bootstrapAdmin() {
  const digits = String(process.env.ADMIN_BOOTSTRAP_PHONE || '').replace(/\D/g, '');
  if (!digits) {
    console.log('Одноразовое назначение администратора пропущено');
    return;
  }
  if (digits.length < 10 || digits.length > 15) {
    throw new Error('ADMIN_BOOTSTRAP_PHONE должен содержать от 10 до 15 цифр');
  }
  const { rows: [user] } = await pool.query(
    `UPDATE users SET role = 'admin' WHERE phone = $1
     RETURNING id, role`, [digits]);
  if (!user) throw new Error('Аккаунт для одноразового назначения администратора не найден');
  console.log(`Учётной записи id=${user.id} назначена роль администратора`);
}

bootstrapAdmin()
  .catch((error) => {
    console.error(`Не удалось назначить администратора: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
