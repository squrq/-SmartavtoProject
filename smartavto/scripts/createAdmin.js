// Создаёт администратора: npm run admin:create -- email password "Имя"
require('dotenv').config();
const bcrypt = require('bcrypt');
const { pool } = require('../src/config/db');
const User = require('../src/models/userModel');

async function main() {
  const [rawEmail, password, rawName = 'Администратор'] = process.argv.slice(2);
  if (!rawEmail || !password) {
    throw new Error('Использование: npm run admin:create -- email password "Имя"');
  }

  const email = rawEmail.trim().toLowerCase();
  const name = rawName.trim();
  if (name.length < 2 || name.length > 100) throw new Error('Имя должно содержать от 2 до 100 символов');
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('Пароль администратора должен содержать от 8 символов и не более 72 байт UTF-8');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
    throw new Error('Укажите корректный email длиной не более 120 символов');
  }
  if (await User.findByEmail(email)) throw new Error('Пользователь с таким email уже существует');

  const user = await User.create({
    full_name: name,
    email,
    password_hash: await bcrypt.hash(password, 10),
    role: 'admin',
  });
  console.log('Администратор создан:', user.email);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
