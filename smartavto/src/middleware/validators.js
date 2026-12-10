const { body, param, query } = require('express-validator');

const PHONE_RE = /^\+?[0-9\s\-()]{10,18}$/;

exports.register = [
  body('full_name').trim().isLength({ min: 2, max: 100 }).withMessage('Имя: 2–100 символов').escape(),
  body('email').trim().isEmail().withMessage('Некорректный email').normalizeEmail(),
  body('password').isLength({ min: 8, max: 72 }).withMessage('Пароль: от 8 символов')
    .matches(/[A-Za-z]/).withMessage('Нужна хотя бы одна буква')
    .matches(/\d/).withMessage('Нужна хотя бы одна цифра'),
];

exports.login = [
  body('email').trim().isEmail().withMessage('Некорректный email').normalizeEmail(),
  body('password').notEmpty().withMessage('Введите пароль'),
];

exports.idParam = [param('id').isInt({ min: 1 }).withMessage('Некорректный id').toInt()];

exports.carQuery = [
  query('brand').optional().isInt({ min: 1 }).toInt(),
  query('body').optional().isInt({ min: 1 }).toInt(),
  query('minPrice').optional().isFloat({ min: 0 }).toFloat(),
  query('maxPrice').optional().isFloat({ min: 0 }).toFloat(),
  query('q').optional().trim().isLength({ max: 60 }),
];

exports.car = [
  body('brand_id').isInt({ min: 1 }).toInt(),
  body('body_type_id').isInt({ min: 1 }).toInt(),
  body('model').trim().isLength({ min: 1, max: 80 }).escape(),
  body('year').isInt({ min: 1990, max: 2100 }).toInt(),
  body('price').isFloat({ gt: 0 }).toFloat(),
  body('engine_volume').optional({ nullable: true }).isFloat({ min: 0, max: 10 }).toFloat(),
  body('horsepower').optional({ nullable: true }).isInt({ min: 1, max: 3000 }).toInt(),
  body('fuel').isIn(['petrol', 'diesel', 'hybrid', 'electric']),
  body('transmission').isIn(['manual', 'automatic']),
  body('mileage').optional().isInt({ min: 0 }).toInt(),
  body('color').optional({ nullable: true }).trim().isLength({ max: 30 }).escape(),
  body('description').optional({ nullable: true }).trim().isLength({ max: 2000 }).escape(),
];

exports.request = [
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Имя: 2–100 символов').escape(),
  body('phone').trim().matches(PHONE_RE).withMessage('Некорректный номер телефона'),
  body('email').optional({ values: 'falsy' }).trim().isEmail().withMessage('Некорректный email').normalizeEmail(),
  body('type').isIn(['purchase', 'consultation']).withMessage('Тип: purchase или consultation'),
  body('car_id').optional({ nullable: true }).isInt({ min: 1 }).toInt(),
  body('message').optional({ nullable: true }).trim().isLength({ max: 1000 }).escape(),
];

exports.requestStatus = [
  body('status').isIn(['new', 'in_progress', 'done', 'rejected']).withMessage('Недопустимый статус'),
];
