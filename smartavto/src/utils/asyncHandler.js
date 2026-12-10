// Передаёт ошибки async-контроллеров в общий обработчик ошибок
module.exports = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
