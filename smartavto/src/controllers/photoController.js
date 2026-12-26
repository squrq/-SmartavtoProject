const fs = require('fs/promises');
const path = require('path');
const { randomUUID } = require('crypto');
const sharp = require('sharp');
const uploads = require('../config/uploads');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');

exports.upload = asyncHandler(async (req, res) => {
  if (!req.files?.length) throw new HttpError(400, 'Выберите фотографии');
  await fs.mkdir(uploads, { recursive: true });
  const written = [];
  try {
    for (const file of req.files) {
      const image = sharp(file.buffer).rotate();
      const metadata = await image.metadata();
      if (!['jpeg', 'png', 'webp'].includes(metadata.format)) {
        throw new HttpError(400, 'Поддерживаются фотографии JPEG, PNG и WebP');
      }
      const name = `${randomUUID()}.webp`;
      const destination = path.join(uploads, name);
      await image.resize({ width: 1800, height: 1400, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 85 }).toFile(destination);
      written.push(name);
    }
  } catch (error) {
    await Promise.all(written.map(name => fs.unlink(path.join(uploads, name)).catch(() => {})));
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, 'Не удалось прочитать фотографию');
  }
  res.status(201).json({ urls: written.map(name => `/uploads/${name}`) });
});
