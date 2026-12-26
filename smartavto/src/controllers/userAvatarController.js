const User = require('../models/userModel');
const UserAvatar = require('../models/userAvatarModel');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');
const { hasExpectedSignature } = require('../middleware/avatarUpload');

exports.get = asyncHandler(async (req, res) => {
  const avatar = await UserAvatar.findByUserId(req.params.id);
  if (!avatar) throw new HttpError(404, 'Фотография профиля не найдена');
  res.set({
    'Content-Type': avatar.content_type,
    'Content-Length': avatar.content.length,
    'Cache-Control': 'public, max-age=0, must-revalidate',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(avatar.content);
});

exports.upload = asyncHandler(async (req, res) => {
  const file = req.file;
  if (!file) throw new HttpError(400, 'Выберите фотографию профиля');
  if (!hasExpectedSignature(file)) {
    throw new HttpError(400, 'Файл не является корректной фотографией JPEG, PNG или WebP');
  }
  await UserAvatar.save(req.user.id, { contentType: file.mimetype, content: file.buffer });
  res.json({ user: await User.findById(req.user.id) });
});

exports.remove = asyncHandler(async (req, res) => {
  await UserAvatar.remove(req.user.id);
  res.json({ user: await User.findById(req.user.id) });
});
