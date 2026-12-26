const router = require('express').Router();
const c = require('../controllers/adminController');
const v = require('../middleware/validators');
const validate = require('../middleware/validate');
const { requireAuth, requireAdmin } = require('../middleware/auth');

router.use(requireAuth, requireAdmin);
router.get('/users', v.userPhoneQuery, validate, c.findUser);
router.get('/users/:id', v.idParam, validate, c.getUser);
router.patch('/users/:id/profile', v.idParam, ...v.profile, validate, c.updateUserProfile);
router.patch('/users/:id/role', v.idParam, v.userRole, validate, c.setUserRole);
router.patch('/users/:id/block', v.idParam, v.userBlock, validate, c.setUserBlocked);

module.exports = router;
