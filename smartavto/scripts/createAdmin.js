// Создаёт администратора: npm run admin:create -- email password "Имя"
require('dotenv').config();
const bcrypt = require('bcrypt');
const { pool } = require('../src/config/db');
const User = require('../src/models/userModel');

(async () => {
  const [email, password, name = 'Администратор'] = process.argv.slice(2);
  if (!email || !password) throw new Error('Использование: npm run admin:create -- email password "Имя"');
  const user = await User.create({
    full_name: name, email, password_hash: await bcrypt.hash(password, 10), role: 'admin' });
  console.log('Админ создан:', user);
  await pool.end();
})().catch((e) => { console.error(e.message); process.exit(1); });
