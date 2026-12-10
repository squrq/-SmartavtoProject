const Request = require('../models/requestModel');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');

exports.create = asyncHandler(async (req, res) => {
  const created = await Request.create({ ...req.body, user_id: req.user ? req.user.id : null });
  res.status(201).json(created);
});

exports.list = asyncHandler(async (req, res) => res.json(await Request.findAll(req.query.status)));

exports.setStatus = asyncHandler(async (req, res) => {
  const r = await Request.updateStatus(req.params.id, req.body.status);
  if (!r) throw new HttpError(404, 'Заявка не найдена');
  res.json(r);
});
