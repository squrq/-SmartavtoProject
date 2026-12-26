const multer = require('multer');
const HttpError = require('../utils/HttpError');

const MAX_AVATAR_SIZE = 5 * 1024 * 1024;
const MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AVATAR_SIZE, files: 1, fields: 0, parts: 1 },
  fileFilter(req, file, callback) {
    if (!MIME_TYPES.has(file.mimetype)) {
      return callback(new HttpError(400, 'Поддерживаются фотографии JPEG, PNG и WebP'));
    }
    callback(null, true);
  },
});

function parseAvatarUpload(req, res, next) {
  upload.single('avatar')(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      const tooLarge = error.code === 'LIMIT_FILE_SIZE';
      return next(new HttpError(tooLarge ? 413 : 400, tooLarge
        ? 'Размер фотографии не должен превышать 5 МБ'
        : 'Можно загрузить только одну фотографию'));
    }
    next(error);
  });
}

function hasExpectedSignature(file) {
  const bytes = file.buffer;
  if (file.mimetype === 'image/jpeg') {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (file.mimetype === 'image/png') {
    return bytes.length >= 8 && bytes.subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  return file.mimetype === 'image/webp' && bytes.length >= 12
    && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
}

module.exports = { parseAvatarUpload, hasExpectedSignature };
