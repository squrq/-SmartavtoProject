const { body, param, query } = require('express-validator');

const PHONE_RE = /^\+?[0-9\s()-]+$/;
const CAR_SORTS = [
  'price_asc', 'price_desc', 'year_asc', 'year_desc',
  'mileage_asc', 'mileage_desc', 'horsepower_asc', 'horsepower_desc', 'newest',
];
const REQUEST_STATUSES = ['new', 'in_progress', 'done', 'rejected'];
const USER_ROLES = ['user', 'operator', 'admin'];
const EMAIL_NORMALIZE_OPTIONS = {
  gmail_remove_dots: false,
  gmail_remove_subaddress: false,
  outlookdotcom_remove_subaddress: false,
  yahoo_remove_subaddress: false,
  icloud_remove_subaddress: false,
};

const normalizePhone = (value) => value.replace(/\D/g, '');

exports.register = [
  body('full_name').isString().withMessage('Имя должно быть текстом').bail()
    .trim().isLength({ min: 2, max: 100 }).withMessage('Имя: 2–100 символов'),
  body('email').isString().withMessage('Email должен быть текстом').bail()
    .trim().isLength({ max: 120 }).isEmail().withMessage('Некорректный email').normalizeEmail(EMAIL_NORMALIZE_OPTIONS),
  body('phone').isString().withMessage('Телефон должен быть текстом').bail()
    .trim().matches(PHONE_RE).withMessage('Некорректный номер телефона').bail()
    .custom((value) => {
      const digits = normalizePhone(value).length;
      return digits >= 10 && digits <= 15;
    }).withMessage('Номер телефона должен содержать от 10 до 15 цифр')
    .customSanitizer(normalizePhone),
  body('password').isString().withMessage('Пароль должен быть текстом').bail()
    .isLength({ min: 8, max: 72 }).withMessage('Пароль: от 8 символов')
    .bail()
    .matches(/[A-Za-z]/).withMessage('Нужна хотя бы одна буква')
    .matches(/\d/).withMessage('Нужна хотя бы одна цифра')
    .custom((value) => Buffer.byteLength(value, 'utf8') <= 72)
    .withMessage('Пароль не должен превышать 72 байта в UTF-8'),
];

exports.login = [
  body().custom((value) => {
    const identifier = value?.identifier ?? value?.email;
    return typeof identifier === 'string' && identifier.trim().length > 0 && identifier.trim().length <= 120;
  }).withMessage('Укажите email или номер телефона'),
  body('identifier').optional().isString().trim().isLength({ min: 1, max: 120 }),
  body('email').optional().isString().trim().isLength({ min: 1, max: 120 }),
  body('password').isString().withMessage('Пароль должен быть текстом').bail()
    .notEmpty().withMessage('Введите пароль')
    .custom((value) => Buffer.byteLength(value, 'utf8') <= 72)
    .withMessage('Пароль не должен превышать 72 байта в UTF-8'),
];

exports.profile = [
  body('full_name').isString().withMessage('Имя должно быть текстом').bail()
    .trim().isLength({ min: 2, max: 100 }).withMessage('Имя: 2–100 символов'),
  body('email').isString().withMessage('Email должен быть текстом').bail()
    .trim().isLength({ max: 120 }).isEmail().withMessage('Некорректный email').normalizeEmail(EMAIL_NORMALIZE_OPTIONS),
  body('phone').isString().withMessage('Телефон должен быть текстом').bail()
    .trim().matches(PHONE_RE).withMessage('Некорректный номер телефона').bail()
    .custom((value) => {
      const digits = normalizePhone(value).length;
      return digits >= 10 && digits <= 15;
    }).withMessage('Номер телефона должен содержать от 10 до 15 цифр')
    .customSanitizer(normalizePhone),
];

exports.requestMessage = [
  body('message').isString().withMessage('Сообщение должно быть текстом').bail()
    .trim().isLength({ min: 1, max: 2000 }).withMessage('Сообщение: от 1 до 2000 символов'),
  body('new_conversation').optional().isBoolean().toBoolean(),
  body('car_id').optional({ nullable: true }).isInt({ min: 1 }).withMessage('Некорректный автомобиль').toInt(),
];

exports.idParam = [param('id').isInt({ min: 1 }).withMessage('Некорректный id').toInt()];

exports.carQuery = [
  query('brand').optional().isString().withMessage('brand должен быть числом').bail().isInt({ min: 1 }).toInt(),
  query('body').optional().isString().withMessage('body должен быть числом').bail().isInt({ min: 1 }).toInt(),
  query('fuel').optional().isString().isIn(['petrol', 'diesel', 'hybrid', 'electric'])
    .withMessage('Недопустимый тип топлива'),
  query('transmission').optional().isString().isIn(['manual', 'automatic'])
    .withMessage('Недопустимый тип коробки передач'),
  query('condition').optional().isString().isIn(['new', 'used'])
    .withMessage('Недопустимое состояние автомобиля'),
  query('drive_type').optional().isString().isIn(['fwd', 'rwd', 'awd', '4wd'])
    .withMessage('Недопустимый тип привода'),
  query('minPrice').optional().isString().withMessage('minPrice должен быть числом').bail()
    .isFloat({ min: 0 }).toFloat(),
  query('maxPrice').optional().isString().withMessage('maxPrice должен быть числом').bail()
    .isFloat({ min: 0 }).toFloat()
    .custom((maxPrice, { req }) => req.query.minPrice === undefined || maxPrice >= req.query.minPrice)
    .withMessage('maxPrice не может быть меньше minPrice'),
  query('minYear').optional().isString().withMessage('minYear должен быть числом').bail()
    .isInt({ min: 1900, max: 2100 }).toInt(),
  query('maxYear').optional().isString().withMessage('maxYear должен быть числом').bail()
    .isInt({ min: 1900, max: 2100 }).toInt()
    .custom((maxYear, { req }) => req.query.minYear === undefined || maxYear >= req.query.minYear)
    .withMessage('maxYear не может быть меньше minYear'),
  query('minMileage').optional().isString().withMessage('minMileage должен быть числом').bail()
    .isInt({ min: 0 }).toInt(),
  query('maxMileage').optional().isString().withMessage('maxMileage должен быть числом').bail()
    .isInt({ min: 0 }).toInt()
    .custom((maxMileage, { req }) => req.query.minMileage === undefined || maxMileage >= req.query.minMileage)
    .withMessage('maxMileage не может быть меньше minMileage'),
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
  body('price').isFloat({ gt: 0, max: 9999999999 })
    .withMessage('Цена должна быть больше 0 и не превышать 9 999 999 999 ₸').toFloat(),
  body('engine_volume').optional({ nullable: true }).isFloat({ min: 0, max: 10 }).toFloat(),
  body('horsepower').optional({ nullable: true }).isInt({ min: 1, max: 3000 }).toInt(),
  body('fuel').isString().isIn(['petrol', 'diesel', 'hybrid', 'electric']),
  body('transmission').isString().isIn(['manual', 'automatic']),
  body('trim').optional({ nullable: true }).isString().withMessage('Комплектация должна быть текстом').bail()
    .trim().isLength({ max: 80 }),
  body('condition').optional().isIn(['new', 'used']).withMessage('Укажите состояние автомобиля'),
  body('drive_type').optional({ nullable: true }).isIn(['fwd', 'rwd', 'awd', '4wd']),
  body('doors').optional({ nullable: true }).isInt({ min: 2, max: 6 }).toInt(),
  body('seats').optional({ nullable: true }).isInt({ min: 1, max: 12 }).toInt(),
  body('torque_nm').optional({ nullable: true }).isInt({ min: 1, max: 5000 }).toInt(),
  body('fuel_consumption').optional({ nullable: true }).isFloat({ min: 0, max: 100 }).toFloat(),
  body('range_km').optional({ nullable: true }).isInt({ min: 0, max: 3000 }).toInt(),
  body('acceleration_seconds').optional({ nullable: true }).isFloat({ min: 0.1, max: 60 }).toFloat(),
  body('top_speed_kmh').optional({ nullable: true }).isInt({ min: 1, max: 500 }).toInt(),
  body('warranty_months').optional({ nullable: true }).isInt({ min: 0, max: 120 }).toInt(),
  body('mileage').optional().isInt({ min: 0 }).toInt(),
  body('color').optional({ nullable: true }).isString().withMessage('Цвет должен быть текстом').bail()
    .trim().isLength({ max: 30 }),
  body('description').optional({ nullable: true }).isString()
    .withMessage('Описание должно быть текстом').bail().trim().isLength({ max: 2000 }),
  body('images').optional().isArray({ max: 8 }).withMessage('Можно добавить не более 8 фотографий')
    .bail().custom((images) => images.every((url) => typeof url === 'string'
      && url.length <= 1000
      && (url.startsWith('/img/') || /^\/api\/car-photos\/[1-9]\d*$/.test(url)
        || /^https:\/\//i.test(url))))
    .withMessage('Фотографии должны быть HTTPS-ссылками, путями /img/ или загруженными в каталог'),
  body('images').optional().customSanitizer((images) => images.map((url) => url.trim())),
  body('specifications').optional().isArray({ max: 15 }).withMessage('Можно добавить не более 15 характеристик')
    .bail().customSanitizer((items) => items.map((item) => ({
      name: typeof item?.name === 'string' ? item.name.trim() : item?.name,
      value: typeof item?.value === 'string' ? item.value.trim() : item?.value,
    })))
    .custom((items) => {
      if (!items.every((item) => typeof item.name === 'string' && item.name.length > 0
        && item.name.length <= 80 && typeof item.value === 'string'
        && item.value.length > 0 && item.value.length <= 255)) return false;
      const names = items.map((item) => item.name.toLocaleLowerCase());
      return new Set(names).size === names.length;
    }).withMessage('Укажите уникальные названия характеристик и значения до 255 символов'),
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
    .trim().isLength({ max: 120 }).isEmail().withMessage('Некорректный email').normalizeEmail(EMAIL_NORMALIZE_OPTIONS),
  body('type').isIn(['purchase', 'consultation']).withMessage('Тип: purchase или consultation'),
  body('car_id').optional({ nullable: true }).isInt({ min: 1 }).toInt(),
  body('message').optional({ nullable: true }).isString().withMessage('Сообщение должно быть текстом').bail()
    .trim().isLength({ max: 1000 }),
];

exports.requestStatus = [
  body('status').isIn(REQUEST_STATUSES).withMessage('Недопустимый статус'),
];

exports.requestQuery = [
  query('status').optional().isString().isIn([...REQUEST_STATUSES, 'active', 'closed']).withMessage('Недопустимый статус заявки'),
];

exports.userPhoneQuery = [
  query('phone').isString().withMessage('Укажите телефон').bail()
    .trim().matches(PHONE_RE).withMessage('Некорректный номер телефона').bail()
    .custom((value) => {
      const digits = normalizePhone(value).length;
      return digits >= 3 && digits <= 15;
    }).withMessage('Для поиска введите не менее 3 цифр')
    .customSanitizer(normalizePhone),
];

exports.userRole = [
  body('role').isString().isIn(USER_ROLES).withMessage('Роль должна быть user, operator или admin'),
];

exports.userBlock = [
  body('is_blocked').isBoolean().withMessage('Укажите состояние блокировки').toBoolean(),
  body('reason').optional({ values: 'falsy' }).isString().withMessage('Причина должна быть текстом').bail()
    .trim().isLength({ max: 255 }).withMessage('Причина блокировки: не более 255 символов'),
];
