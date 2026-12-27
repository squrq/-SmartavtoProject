const Request = require('../models/requestModel');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');

exports.create = asyncHandler(async (req, res) => {
  if (req.body.type === 'purchase' && (!req.user || !req.body.car_id)) {
    throw new HttpError(400, 'Для покупки войдите в аккаунт и выберите автомобиль');
  }
  const created = await Request.create({ ...req.body, user_id: req.user ? req.user.id : null });
  if (created.outcome === 'open_purchase_exists') {
    return res.status(409).json({
      message: 'У вас уже есть открытая заявка по автомобилю. Завершите её, чтобы создать новую.',
      code: 'OPEN_PURCHASE_EXISTS',
      request_id: created.request_id,
    });
  }
  if (created.outcome === 'open_consultation_exists') {
    return res.status(409).json({
      message: 'У вас уже есть открытая консультация по этому запросу. Продолжите переписку в кабинете.',
      code: 'OPEN_CONSULTATION_EXISTS',
      request_id: created.request_id,
    });
  }
  res.status(201).json(created);
});

exports.openSupport = asyncHandler(async (req, res) => {
  const result = await Request.openSupport(req.user, req.body.message, req.body.new_conversation === true);
  if (result.outcome === 'limit') {
    throw new HttpError(409, 'Можно иметь до 3 открытых обращений в поддержку. После закрытия одного можно создать новое.');
  }
  res.status(201).json(result.request || result);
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

exports.assign = asyncHandler(async (req, res) => {
  const result = await Request.assignOperator(req.params.id, req.user.id);
  if (result.outcome === 'not_found') throw new HttpError(404, 'Обращение не найдено');
  if (result.outcome === 'closed') throw new HttpError(409, 'Закрытое обращение нельзя принять');
  if (result.outcome === 'assigned_to_other') {
    throw new HttpError(409, 'Это обращение уже принял другой оператор');
  }
  res.json({ request: result.request });
});

exports.messages = asyncHandler(async (req, res) => {
  await accessibleRequest(req.params.id, req.user);
  res.json(await Request.findMessages(req.params.id));
});

exports.markMessagesRead = asyncHandler(async (req, res) => {
  const request = await accessibleRequest(req.params.id, req.user);
  if (req.user.role === 'operator' && Number(request.assigned_operator_id) !== Number(req.user.id)) {
    throw new HttpError(403, 'Прочитать переписку может только назначенный оператор');
  }
  const count = await Request.markMessagesRead(req.params.id, req.user.id);
  res.json({ marked_read: count });
});

exports.addMessage = asyncHandler(async (req, res) => {
  const request = await accessibleRequest(req.params.id, req.user);
  if (['done', 'rejected'].includes(request.status)) throw new HttpError(409, 'Переписка по закрытому обращению недоступна');
  if (req.user.role === 'operator' && !request.assigned_operator_id) {
    throw new HttpError(409, 'Сначала примите обращение в очереди');
  }
  if (req.user.role === 'operator' && Number(request.assigned_operator_id) !== Number(req.user.id)) {
    throw new HttpError(403, 'Обращение принято другим оператором');
  }
  const created = await Request.addMessage(req.params.id, req.user.id, req.user.role, req.body.message);
  if (!created) throw new HttpError(404, 'Обращение не найдено');
  res.status(201).json(created);
});

exports.setStatus = asyncHandler(async (req, res) => {
  const request = await Request.findById(req.params.id);
  if (!request) throw new HttpError(404, 'Заявка не найдена');
  if (req.user.role === 'operator' && Number(request.assigned_operator_id) !== Number(req.user.id)) {
    throw new HttpError(409, 'Сначала примите заявку, чтобы управлять её статусом');
  }
  const r = await Request.updateStatus(req.params.id, req.body.status);
  if (!r) throw new HttpError(404, 'Заявка не найдена');
  res.json(r);
});
