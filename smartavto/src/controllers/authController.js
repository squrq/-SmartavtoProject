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
  const { email, password } = req.body;
  const user = await User.findByEmail(email);
  // одинаковое сообщение, чтобы не раскрывать, существует ли email
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw new HttpError(401, 'Неверный email или пароль');
  }
  const { password_hash, ...safe } = user;
  res.json({ user: safe, token: sign(user) });
});

exports.me = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) throw new HttpError(404, 'Пользователь не найден');
  res.json(user);
});
