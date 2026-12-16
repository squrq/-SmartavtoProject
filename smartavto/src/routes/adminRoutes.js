const router = require('express').Router();
const c = require('../controllers/adminController');
const v = require('../middleware/validators');
const validate = require('../middleware/validate');
const { requireAuth, requireAdmin } = require('../middleware/auth');

router.use(requireAuth, requireAdmin);
router.get('/users', v.userPhoneQuery, validate, c.findUser);
router.patch('/users/:id/role', v.idParam, v.userRole, validate, c.setUserRole);

module.exports = router;
