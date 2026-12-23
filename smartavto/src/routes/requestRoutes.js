const router = require('express').Router();
const c = require('../controllers/requestController');
const v = require('../middleware/validators');
const validate = require('../middleware/validate');
const { optionalAuth, requireAuth, requireStaff } = require('../middleware/auth');

router.post('/', optionalAuth, v.request, validate, c.create);
router.get('/mine', requireAuth, c.mine);
router.get('/', requireAuth, v.requestQuery, validate, c.list);
router.get('/:id/messages', requireAuth, v.idParam, validate, c.messages);
router.post('/:id/messages', requireAuth, v.idParam, v.requestMessage, validate, c.addMessage);
router.patch('/:id/status', requireAuth, requireStaff, v.idParam, v.requestStatus, validate, c.setStatus);

module.exports = router;
