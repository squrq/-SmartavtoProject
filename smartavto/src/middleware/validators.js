const { body, param, query } = require('express-validator');

const PHONE_RE = /^\+?[0-9\s()-]+$/;
const CAR_SORTS = ['price_asc', 'price_desc', 'year_desc', 'newest'];
const REQUEST_STATUSES = ['new', 'in_progress', 'done', 'rejected'];

exports.register = [
  body('full_name').isString().withMessage('Имя должно быть текстом').bail()
    .trim().isLength({ min: 2, max: 100 }).withMessage('Имя: 2–100 символов'),
  body('email').isString().withMessage('Email должен быть текстом').bail()
    .trim().isLength({ max: 120 }).isEmail().withMessage('Некорректный email').normalizeEmail(),
  body('password').isString().withMessage('Пароль должен быть текстом').bail()
    .isLength({ min: 8, max: 72 }).withMessage('Пароль: от 8 символов')
    .bail()
    .matches(/[A-Za-z]/).withMessage('Нужна хотя бы одна буква')
    .matches(/\d/).withMessage('Нужна хотя бы одна цифра')
    .custom((value) => Buffer.byteLength(value, 'utf8') <= 72)
    .withMessage('Пароль не должен превышать 72 байта в UTF-8'),
];

exports.login = [
  body('email').isString().withMessage('Email должен быть текстом').bail()
    .trim().isLength({ max: 120 }).isEmail().withMessage('Некорректный email').normalizeEmail(),
  body('password').isString().withMessage('Пароль должен быть текстом').bail()
    .notEmpty().withMessage('Введите пароль')
    .custom((value) => Buffer.byteLength(value, 'utf8') <= 72)
    .withMessage('Пароль не должен превышать 72 байта в UTF-8'),
];

exports.idParam = [param('id').isInt({ min: 1 }).withMessage('Некорректный id').toInt()];

exports.carQuery = [
  query('brand').optional().isString().withMessage('brand должен быть числом').bail().isInt({ min: 1 }).toInt(),
  query('body').optional().isString().withMessage('body должен быть числом').bail().isInt({ min: 1 }).toInt(),
  query('minPrice').optional().isString().withMessage('minPrice должен быть числом').bail()
    .isFloat({ min: 0 }).toFloat(),
  query('maxPrice').optional().isString().withMessage('maxPrice должен быть числом').bail()
    .isFloat({ min: 0 }).toFloat()
    .custom((maxPrice, { req }) => req.query.minPrice === undefined || maxPrice >= req.query.minPrice)
    .withMessage('maxPrice не может быть меньше minPrice'),
  query('q').optional().isString().withMessage('q должен быть текстом').bail().trim().isLength({ max: 60 }),
  query('sort').optional().isString().withMessage('sort должен быть текстом').bail()
    .isIn(CAR_SORTS).withMessage('Недопустимый параметр сортировки'),
];

exports.car = [
  body('brand_id').isInt({ min: 1 }).toInt(),
  body('body_type_id').isInt({ min: 1 }).toInt(),
  body('model').isString().withMessage('Модель должна быть текстом').bail()
    .trim().isLength({ min: 1, max: 80 }),
  body('year').isInt({ min: 1990, max: 2100 }).toInt(),
  body('price').isFloat({ gt: 0 }).toFloat(),
  body('engine_volume').optional({ nullable: true }).isFloat({ min: 0, max: 10 }).toFloat(),
  body('horsepower').optional({ nullable: true }).isInt({ min: 1, max: 3000 }).toInt(),
  body('fuel').isString().isIn(['petrol', 'diesel', 'hybrid', 'electric']),
  body('transmission').isString().isIn(['manual', 'automatic']),
  body('mileage').optional().isInt({ min: 0 }).toInt(),
  body('color').optional({ nullable: true }).isString().withMessage('Цвет должен быть текстом').bail()
    .trim().isLength({ max: 30 }),
  body('description').optional({ nullable: true }).isString()
    .withMessage('Описание должно быть текстом').bail().trim().isLength({ max: 2000 }),
];

exports.request = [
  body('name').isString().withMessage('Имя должно быть текстом').bail()
    .trim().isLength({ min: 2, max: 100 }).withMessage('Имя: 2–100 символов'),
  body('phone').isString().withMessage('Телефон должен быть текстом').bail()
    .trim().isLength({ min: 10, max: 25 }).withMessage('Телефон должен содержать от 10 до 25 символов')
    .bail().matches(PHONE_RE).withMessage('Некорректный номер телефона')
    .bail().custom((value) => {
      const digits = value.replace(/\D/g, '').length;
      return digits >= 10 && digits <= 15;
    }).withMessage('Номер телефона должен содержать от 10 до 15 цифр'),
  body('email').optional({ values: 'falsy' }).isString().withMessage('Email должен быть текстом').bail()
    .trim().isLength({ max: 120 }).isEmail().withMessage('Некорректный email').normalizeEmail(),
  body('type').isIn(['purchase', 'consultation']).withMessage('Тип: purchase или consultation'),
  body('car_id').optional({ nullable: true }).isInt({ min: 1 }).toInt(),
  body('message').optional({ nullable: true }).isString().withMessage('Сообщение должно быть текстом').bail()
    .trim().isLength({ max: 1000 }),
];

exports.requestStatus = [
  body('status').isIn(REQUEST_STATUSES).withMessage('Недопустимый статус'),
];

exports.requestQuery = [
  query('status').optional().isString().isIn(REQUEST_STATUSES).withMessage('Недопустимый статус заявки'),
];
