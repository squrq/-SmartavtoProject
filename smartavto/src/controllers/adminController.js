const User = require('../models/userModel');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');

exports.findUser = asyncHandler(async (req, res) => {
  const users = await User.findByPhone(req.query.phone);
  res.json({ user: users[0] || null });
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
