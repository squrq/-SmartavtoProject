const Car = require('../models/carModel');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');

exports.list = asyncHandler(async (req, res) => res.json(await Car.findAll(req.query)));

exports.get = asyncHandler(async (req, res) => {
  const car = await Car.findById(req.params.id);
  if (!car) throw new HttpError(404, 'Автомобиль не найден');
  res.json(car);
});

exports.create = asyncHandler(async (req, res) => res.status(201).json(await Car.create(req.body)));

exports.update = asyncHandler(async (req, res) => {
  const car = await Car.update(req.params.id, req.body);
  if (!car) throw new HttpError(404, 'Автомобиль не найден');
  res.json(car);
});

exports.remove = asyncHandler(async (req, res) => {
  if (!(await Car.remove(req.params.id))) throw new HttpError(404, 'Автомобиль не найден');
  res.status(204).end();
});
