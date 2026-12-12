const jwt = require('jsonwebtoken');
const HttpError = require('../utils/HttpError');

function readBearerToken(req) {
  const header = req.get('authorization');
  if (!header) return null;
  const match = /^Bearer\s+([^\s]+)$/i.exec(header);
  if (!match) throw new HttpError(401, 'Формат заголовка Authorization должен быть Bearer <token>');
  return match[1];
}

// Необязательная авторизация: если токен есть и верный — заполняем req.user
function optionalAuth(req, res, next) {
  try {
    const token = readBearerToken(req);
    if (token) req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (error) {
    next(error instanceof HttpError ? error : new HttpError(401, 'Токен недействителен или истёк'));
  }
}

function requireAuth(req, res, next) {
  let token;
  try {
    token = readBearerToken(req);
  } catch (error) {
    return next(error);
  }
  if (!token) return next(new HttpError(401, 'Требуется авторизация'));
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    next(new HttpError(401, 'Токен недействителен или истёк'));
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return next(new HttpError(403, 'Доступ только для администратора'));
  }
  next();
}

module.exports = { optionalAuth, requireAuth, requireAdmin };
