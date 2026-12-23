const Request = require('../models/requestModel');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');

exports.create = asyncHandler(async (req, res) => {
  const created = await Request.create({ ...req.body, user_id: req.user ? req.user.id : null });
  res.status(201).json(created);
});

exports.list = asyncHandler(async (req, res) => {
  if (['admin', 'operator'].includes(req.user.role)) return res.json(await Request.findAll(req.query.status));
  res.json(await Request.findAll(null, req.user.id));
});

exports.mine = asyncHandler(async (req, res) => res.json(await Request.findAll(null, req.user.id)));

async function accessibleRequest(id, user) {
  const request = await Request.findById(id);
  if (!request) throw new HttpError(404, 'Обращение не найдено');
  if (!['admin', 'operator'].includes(user.role) && Number(request.user_id) !== Number(user.id)) {
    throw new HttpError(403, 'Нет доступа к этому обращению');
  }
  return request;
}

exports.messages = asyncHandler(async (req, res) => {
  await accessibleRequest(req.params.id, req.user);
  res.json(await Request.findMessages(req.params.id));
});

exports.addMessage = asyncHandler(async (req, res) => {
  await accessibleRequest(req.params.id, req.user);
  const created = await Request.addMessage(req.params.id, req.user.id, req.user.role, req.body.message);
  if (!created) throw new HttpError(404, 'Обращение не найдено');
  res.status(201).json(created);
});

exports.setStatus = asyncHandler(async (req, res) => {
  const r = await Request.updateStatus(req.params.id, req.body.status);
  if (!r) throw new HttpError(404, 'Заявка не найдена');
  res.json(r);
});
