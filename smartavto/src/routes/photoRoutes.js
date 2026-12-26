const router = require('express').Router();
const multer = require('multer');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { upload } = require('../controllers/photoController');
const HttpError = require('../utils/HttpError');

const receive = multer({ storage: multer.memoryStorage(), limits: { files: 8, fileSize: 10 * 1024 * 1024 } }).array('photos', 8);

router.post('/', requireAuth, requireAdmin, (req, res, next) => {
  receive(req, res, error => {
    if (error) return next(new HttpError(400, 'Выберите до 8 фотографий размером до 10 МБ каждая'));
    next();
  });
}, upload);

module.exports = router;
