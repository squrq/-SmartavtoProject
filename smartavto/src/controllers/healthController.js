const db = require('../config/db');

exports.health = (req, res) => res.json({ status: 'ok' });

exports.ready = async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ status: 'ready' });
  } catch {
    res.status(503).json({
      status: 'unavailable',
      message: 'Сервис временно недоступен',
      code: 'DATABASE_UNAVAILABLE',
    });
  }
};
