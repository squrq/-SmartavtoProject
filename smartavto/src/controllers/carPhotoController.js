const multer = require('multer');
const CarPhoto = require('../models/carPhotoModel');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');

const MAX_PHOTO_SIZE = 5 * 1024 * 1024;
const MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_SIZE, files: 8, fields: 0, parts: 8 },
  fileFilter(req, file, callback) {
    if (!MIME_TYPES.has(file.mimetype)) {
      return callback(new HttpError(400, 'Поддерживаются фотографии JPEG, PNG и WebP'));
    }
    callback(null, true);
  },
});

function parsePhotoUpload(req, res, next) {
  upload.array('photos', 8)(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      const tooLarge = error.code === 'LIMIT_FILE_SIZE';
      return next(new HttpError(tooLarge ? 413 : 400, tooLarge
        ? 'Размер фотографии не должен превышать 5 МБ'
        : 'Можно загрузить не более 8 фотографий'));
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
    return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  return file.mimetype === 'image/webp' && bytes.length >= 12
    && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
}

exports.parseUpload = parsePhotoUpload;

exports.upload = asyncHandler(async (req, res) => {
  if (!req.files?.length) throw new HttpError(400, 'Выберите хотя бы одну фотографию');
  if (!req.files.every(hasExpectedSignature)) {
    throw new HttpError(400, 'Один из файлов не является корректной фотографией JPEG, PNG или WebP');
  }

  await CarPhoto.removeExpiredOrphans();
  const ids = await Promise.all(req.files.map((file) => CarPhoto.create({
    contentType: file.mimetype,
    content: file.buffer,
  })));
  res.status(201).json({ urls: ids.map((id) => `/api/car-photos/${id}`) });
});

exports.get = asyncHandler(async (req, res) => {
  const photo = await CarPhoto.findById(req.params.id);
  if (!photo) throw new HttpError(404, 'Фотография не найдена');
  res.set({
    'Content-Type': photo.content_type,
    'Content-Length': photo.content.length,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(photo.content);
});
