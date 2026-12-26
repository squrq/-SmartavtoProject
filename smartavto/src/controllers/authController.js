const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/userModel');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');

const sign = (u) => jwt.sign({ id: u.id }, process.env.JWT_SECRET,
  { expiresIn: process.env.JWT_EXPIRES_IN || '2h' });

exports.register = asyncHandler(async (req, res) => {
  const { full_name, email, phone, password } = req.body;
  if (await User.findByEmail(email)) throw new HttpError(409, 'Email уже зарегистрирован');
  if ((await User.findByPhone(phone)).length) throw new HttpError(409, 'Телефон уже зарегистрирован');
  const password_hash = await bcrypt.hash(password, 10); // соль включена в bcrypt
  const user = await User.create({ full_name, email, phone, password_hash });
  res.status(201).json({ user, token: sign(user) });
});

exports.login = asyncHandler(async (req, res) => {
  const { identifier, email, password } = req.body;
  const user = await User.findByLogin(identifier || email);
  // одинаковое сообщение, чтобы не раскрывать, существует ли учётная запись
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw new HttpError(401, 'Неверный email, телефон или пароль');
  }
  if (user.is_blocked) throw new HttpError(403, 'Учётная запись заблокирована. Обратитесь к администратору.');
  const { password_hash, ...safe } = user;
  res.json({ user: safe, token: sign(user) });
});

exports.updateMe = asyncHandler(async (req, res) => {
  try {
    const user = await User.updateProfile(req.user.id, req.body);
    if (!user) throw new HttpError(404, 'Пользователь не найден');
    res.json({ user });
  } catch (error) {
    if (error.code === '23505') throw new HttpError(409, 'Email или телефон уже используется другим аккаунтом');
    throw error;
  }
});

exports.me = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) throw new HttpError(404, 'Пользователь не найден');
  res.json(user);
});
