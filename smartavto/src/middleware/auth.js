const jwt = require('jsonwebtoken');
const HttpError = require('../utils/HttpError');

// Необязательная авторизация: если токен есть и верный — заполняем req.user
function optionalAuth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (token) {
    try { req.user = jwt.verify(token, process.env.JWT_SECRET); } catch { /* игнорируем */ }
  }
  next();
}

function requireAuth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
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
