const User = require('../models/userModel');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');

exports.findUser = asyncHandler(async (req, res) => {
  const users = await User.searchByPhone(req.query.phone);
  res.json({ users });
});

exports.getUser = asyncHandler(async (req, res) => {
  const user = await User.findAdminDetails(req.params.id);
  if (!user) throw new HttpError(404, 'Пользователь не найден');
  res.json({ user });
});

exports.updateUserProfile = asyncHandler(async (req, res) => {
  try {
    const user = await User.updateProfile(req.params.id, req.body);
    if (!user) throw new HttpError(404, 'Пользователь не найден');
    res.json({ user });
  } catch (error) {
    if (error.code === '23505') throw new HttpError(409, 'Email или телефон уже используется другим аккаунтом');
    throw error;
  }
});

exports.setUserRole = asyncHandler(async (req, res) => {
  const result = await User.updateRole(req.params.id, req.body.role, req.user.id);
  if (result.outcome === 'not_found') throw new HttpError(404, 'Пользователь не найден');
  if (result.outcome === 'self_change') {
    throw new HttpError(409, 'Нельзя снять роль администратора со своей учётной записи');
  }
  if (result.outcome === 'last_admin') {
    throw new HttpError(409, 'Нельзя снять роль у последнего администратора');
  }
  res.json({ user: result.user });
});

exports.setUserBlocked = asyncHandler(async (req, res) => {
  const result = await User.setBlocked(req.params.id, req.body.is_blocked, req.body.reason, req.user.id);
  if (result.outcome === 'not_found') throw new HttpError(404, 'Пользователь не найден');
  if (result.outcome === 'self_block') throw new HttpError(409, 'Нельзя заблокировать свою учётную запись');
  if (result.outcome === 'last_admin') throw new HttpError(409, 'Нельзя заблокировать последнего действующего администратора');
  res.json({ user: result.user });
});
