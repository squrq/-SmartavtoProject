const router = require('express').Router();
const c = require('../controllers/carPhotoController');
const v = require('../middleware/validators');
const validate = require('../middleware/validate');
const { requireAuth, requireAdmin } = require('../middleware/auth');

router.get('/:id', v.idParam, validate, c.get);
router.post('/', requireAuth, requireAdmin, c.parseUpload, c.upload);

module.exports = router;
