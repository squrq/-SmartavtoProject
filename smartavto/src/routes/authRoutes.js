const router = require('express').Router();
const c = require('../controllers/authController');
const v = require('../middleware/validators');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { parseAvatarUpload } = require('../middleware/avatarUpload');
const avatar = require('../controllers/userAvatarController');

router.post('/register', v.register, validate, c.register);
router.post('/login', v.login, validate, c.login);
router.get('/me', requireAuth, c.me);
router.patch('/me', requireAuth, v.profile, validate, c.updateMe);
router.post('/me/avatar', requireAuth, parseAvatarUpload, avatar.upload);
router.delete('/me/avatar', requireAuth, avatar.remove);

module.exports = router;
