const Ref = require('../models/referenceModel');
const asyncHandler = require('../utils/asyncHandler');

exports.brands = asyncHandler(async (req, res) => res.json(await Ref.brands()));
exports.bodyTypes = asyncHandler(async (req, res) => res.json(await Ref.bodyTypes()));
exports.stats = asyncHandler(async (req, res) => res.json(await Ref.stats()));
