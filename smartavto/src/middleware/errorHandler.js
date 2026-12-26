function notFound(req, res) {
  res.status(404).json({ message: 'Маршрут не найден', code: 'NOT_FOUND' });
}

const DATABASE_ERRORS = {
  '22P02': [400, 'Некорректное значение'],
  '23502': [400, 'Не заполнено обязательное поле'],
  '23503': [400, 'Указана связанная запись, которая отсутствует'],
  '23505': [409, 'Запись с такими данными уже существует'],
  '23514': [400, 'Значение не соответствует допустимым ограничениям'],
  '22001': [400, 'Значение превышает допустимую длину'],
  '22003': [400, 'Число превышает допустимый диапазон'],
  '40001': [409, 'Конфликт записи. Повторите запрос'],
};

const UNAVAILABLE_DATABASE_CODES = new Set([
  '08000', '08003', '08006', '57P01', '57P02', '57P03',
  'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND',
]);

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  let status = Number.isInteger(err.statusCode) ? err.statusCode : err.status;
  let message = err.message;
  let code = err.code;

  if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Некорректный JSON в теле запроса';
    code = 'INVALID_JSON';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Размер тела запроса превышает 100 КБ';
    code = 'PAYLOAD_TOO_LARGE';
  } else if (DATABASE_ERRORS[err.code]) {
    [status, message] = DATABASE_ERRORS[err.code];
    code = 'DATABASE_CONSTRAINT';
  } else if (UNAVAILABLE_DATABASE_CODES.has(err.code)) {
    status = 503;
    message = 'Сервис временно недоступен';
    code = 'DATABASE_UNAVAILABLE';
  }

  if (!Number.isInteger(status) || status < 400 || status > 599) status = 500;
  if (status === 500) {
    console.error(err);
    message = 'Внутренняя ошибка сервера';
    code = 'INTERNAL_ERROR';
  } else if (!message) {
    message = 'Запрос не может быть обработан';
  }
  if (!code) {
    code = ({
      400: 'BAD_REQUEST',
      401: 'UNAUTHENTICATED',
      403: 'FORBIDDEN',
      404: 'NOT_FOUND',
      409: 'CONFLICT',
      413: 'PAYLOAD_TOO_LARGE',
      503: 'SERVICE_UNAVAILABLE',
    })[status] || 'REQUEST_ERROR';
  }

  res.status(status).json({ message, code });
}

module.exports = { notFound, errorHandler };
