const jwt = require('jsonwebtoken');
const HttpError = require('../utils/HttpError');
const User = require('../models/userModel');

function readBearerToken(req) {
  const header = req.get('authorization');
  if (!header) return null;
  const match = /^Bearer\s+([^\s]+)$/i.exec(header);
  if (!match) throw new HttpError(401, 'Формат заголовка Authorization должен быть Bearer <token>');
  return match[1];
}

async function loadCurrentUser(req, token) {
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw new HttpError(401, 'Токен недействителен или истёк');
  }
  const id = Number(payload.id);
  if (!Number.isInteger(id) || id < 1) throw new HttpError(401, 'Токен недействителен или истёк');
  const user = await User.findById(id);
  if (!user) throw new HttpError(401, 'Учётная запись не найдена');
  if (user.is_blocked) throw new HttpError(403, 'Учётная запись заблокирована. Обратитесь к администратору.');
  req.user = user;
}

// Роль берётся из БД при каждом запросе: изменение роли начинает действовать сразу.
function optionalAuth(req, res, next) {
  let token;
  try {
    token = readBearerToken(req);
  } catch (error) {
    return next(error);
  }
  if (!token) return next();
  loadCurrentUser(req, token).then(() => next()).catch(next);
}

function requireAuth(req, res, next) {
  let token;
  try {
    token = readBearerToken(req);
  } catch (error) {
    return next(error);
  }
  if (!token) return next(new HttpError(401, 'Требуется авторизация'));
  loadCurrentUser(req, token).then(() => next()).catch(next);
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return next(new HttpError(403, 'Доступ только для администратора'));
  }
  next();
}

function requireStaff(req, res, next) {
  if (!req.user || !['admin', 'operator'].includes(req.user.role)) {
    return next(new HttpError(403, 'Доступ только для администратора или оператора'));
  }
  next();
}

module.exports = { optionalAuth, requireAuth, requireAdmin, requireStaff };
