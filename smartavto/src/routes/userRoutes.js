const router = require('express').Router();
const c = require('../controllers/userAvatarController');
const v = require('../middleware/validators');
const validate = require('../middleware/validate');

router.get('/:id/avatar', v.idParam, validate, c.get);

module.exports = router;
