const fs = require('fs/promises');
const path = require('path');
const { randomUUID } = require('crypto');
const sharp = require('sharp');
const uploads = require('../config/uploads');
const User = require('../models/userModel');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');

const directory = path.join(uploads, 'avatars');

async function removeFile(url) {
  const match = /^\/uploads\/avatars\/([a-f0-9-]{36}\.webp)$/.exec(url || '');
  if (match) await fs.unlink(path.join(directory, match[1])).catch(() => {});
}

exports.upload = asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Выберите фотографию');
  let image;
  try {
    const input = sharp(req.file.buffer).rotate();
    const metadata = await input.metadata();
    if (!['jpeg', 'png', 'webp'].includes(metadata.format)) throw new Error('format');
    image = await input.resize(512, 512, { fit: 'cover' }).webp({ quality: 85 }).toBuffer();
  } catch {
    throw new HttpError(400, 'Выберите фотографию JPEG, PNG или WebP');
  }
  const name = `${randomUUID()}.webp`;
  const url = `/uploads/avatars/${name}`;
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(path.join(directory, name), image);
  let user;
  try {
    user = await User.updateAvatar(req.user.id, url);
    if (!user) throw new HttpError(404, 'Пользователь не найден');
  } catch (error) {
    await removeFile(url);
    throw error;
  }
  await removeFile(req.user.avatar_url);
  res.json({ user });
});

exports.remove = asyncHandler(async (req, res) => {
  const user = await User.updateAvatar(req.user.id, null);
  if (!user) throw new HttpError(404, 'Пользователь не найден');
  await removeFile(req.user.avatar_url);
  res.json({ user });
});
