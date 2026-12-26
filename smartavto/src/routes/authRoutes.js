const router = require('express').Router();
const c = require('../controllers/authController');
const v = require('../middleware/validators');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const multer = require('multer');
const avatar = require('../controllers/avatarController');
const HttpError = require('../utils/HttpError');
const receiveAvatar = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } }).single('avatar');

router.post('/register', v.register, validate, c.register);
router.post('/login', v.login, validate, c.login);
router.get('/me', requireAuth, c.me);
router.patch('/me', requireAuth, v.profile, validate, c.updateMe);
router.post('/me/avatar', requireAuth, (req, res, next) => {
  receiveAvatar(req, res, error => {
    if (error) return next(new HttpError(400, 'Размер фотографии должен быть до 5 МБ'));
    next();
  });
}, avatar.upload);
router.delete('/me/avatar', requireAuth, avatar.remove);

module.exports = router;
