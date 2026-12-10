const router = require('express').Router();
const c = require('../controllers/carController');
const v = require('../middleware/validators');
const validate = require('../middleware/validate');
const { requireAuth, requireAdmin } = require('../middleware/auth');

router.get('/', v.carQuery, validate, c.list);
router.get('/:id', v.idParam, validate, c.get);
router.post('/', requireAuth, requireAdmin, v.car, validate, c.create);
router.put('/:id', requireAuth, requireAdmin, v.idParam, v.car, validate, c.update);
router.delete('/:id', requireAuth, requireAdmin, v.idParam, validate, c.remove);

module.exports = router;
