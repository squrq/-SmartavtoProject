const router = require('express').Router();
const c = require('../controllers/authController');
const v = require('../middleware/validators');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');

router.post('/register', v.register, validate, c.register);
router.post('/login', v.login, validate, c.login);
router.get('/me', requireAuth, c.me);
router.patch('/me', requireAuth, v.profile, validate, c.updateMe);

module.exports = router;
