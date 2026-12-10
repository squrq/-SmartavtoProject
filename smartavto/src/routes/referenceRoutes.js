const router = require('express').Router();
const c = require('../controllers/referenceController');

router.get('/brands', c.brands);
router.get('/body-types', c.bodyTypes);
router.get('/stats', c.stats);

module.exports = router;
