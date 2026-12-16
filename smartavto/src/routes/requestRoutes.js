const router = require('express').Router();
const c = require('../controllers/requestController');
const v = require('../middleware/validators');
const validate = require('../middleware/validate');
const { optionalAuth, requireAuth, requireStaff } = require('../middleware/auth');

router.post('/', optionalAuth, v.request, validate, c.create);
router.get('/', requireAuth, requireStaff, v.requestQuery, validate, c.list);
router.patch('/:id/status', requireAuth, requireStaff, v.idParam, v.requestStatus, validate, c.setStatus);

module.exports = router;
