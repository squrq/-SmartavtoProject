require('dotenv').config();
const { getConfig } = require('./src/config/env');

let config;
try {
  config = getConfig();
} catch (error) {
  console.error(`Ошибка конфигурации: ${error.message}`);
  process.exit(1);
}

const { pool } = require('./src/config/db');
const app = require('./src/app');
const server = app.listen(config.port, () => {
  console.log(`SmartAvto запущен на порту ${config.port}`);
});

server.on('error', (error) => {
  console.error(`Не удалось запустить SmartAvto: ${error.message}`);
  process.exitCode = 1;
});

let isShuttingDown = false;
async function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`Получен ${signal}, завершаем работу сервера`);

  server.close(async (error) => {
    if (error) console.error('Ошибка при остановке HTTP-сервера:', error.message);
    try {
      await pool.end();
    } catch (poolError) {
      console.error('Ошибка при закрытии соединений с БД:', poolError.message);
      process.exitCode = 1;
    }
  });
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
