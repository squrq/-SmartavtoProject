// Создаёт или повышает аккаунт администратора: npm run admin:create -- email phone "Имя"
require('dotenv').config();
const { pool, query } = require('../src/config/db');
const User = require('../src/models/userModel');
const bcrypt = require('bcrypt');

async function main() {
  const [rawEmail, rawPhone, ...nameParts] = process.argv.slice(2);
  const password = process.env.ADMIN_PASSWORD;
  if (!rawEmail || !rawPhone || !password) {
    throw new Error('Использование: задайте ADMIN_PASSWORD в окружении и выполните npm run admin:create -- email +77000000000 "Имя"');
  }

  const email = rawEmail.trim().toLowerCase();
  const phone = rawPhone.replace(/\D/g, '');
  const name = (nameParts.join(' ').trim() || 'Администратор');
  if (name.length < 2 || name.length > 100) throw new Error('Имя должно содержать от 2 до 100 символов');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
    throw new Error('Укажите корректный email длиной не более 120 символов');
  }
  if (phone.length < 10 || phone.length > 15) throw new Error('Телефон должен содержать от 10 до 15 цифр');
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72
    || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new Error('Пароль администратора должен содержать букву и цифру, не менее 8 символов и не более 72 байт UTF-8');
  }

  const existingByPhone = (await User.findByPhone(phone))[0];
  const existingByEmail = await User.findByEmail(email);
  if (existingByPhone && (!existingByEmail || existingByPhone.id !== existingByEmail.id)) {
    throw new Error('Этот телефон уже привязан к другой учётной записи');
  }

  let user;
  const passwordHash = await bcrypt.hash(password, 10);
  if (existingByEmail) {
    user = (await query(
      `UPDATE users SET role = 'admin', phone = $1, password_hash = $2, full_name = $3
       WHERE id = $4
       RETURNING id, full_name, email, phone, role`, [phone, passwordHash, name, existingByEmail.id])).rows[0];
  } else {
    user = await User.create({ full_name: name, email, phone, password_hash: passwordHash, role: 'admin' });
  }
  console.log(`Администратор готов: ${user.email} (${user.phone})`);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
