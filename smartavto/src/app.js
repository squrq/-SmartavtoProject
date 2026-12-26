const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const healthController = require('./controllers/healthController');

const app = express();

function configuredOrigins() {
  return new Set((process.env.CORS_ORIGINS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => {
      let origin;
      try {
        origin = new URL(value);
      } catch {
        throw new Error(`Некорректный адрес в CORS_ORIGINS: ${value}`);
      }
      if (!['http:', 'https:'].includes(origin.protocol) || origin.username || origin.password
        || origin.pathname !== '/' || origin.search || origin.hash) {
        throw new Error(`В CORS_ORIGINS указывайте только origin (схема и домен): ${value}`);
      }
      return origin.origin;
    }));
}

const allowedOrigins = configuredOrigins();
const corsOptions = {
  methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type'],
  maxAge: 600,
  optionsSuccessStatus: 204,
};

function corsForRequest(req, res, next) {
  cors({
    ...corsOptions,
    origin(origin, callback) {
      if (!origin) return callback(null, true);

      let parsedOrigin;
      try {
        parsedOrigin = new URL(origin);
      } catch {
        return callback(null, false);
      }

      // Разрешаем тот же origin, чтобы сайт и API на одном Express-сервере
      // работали без ручной настройки CORS_ORIGINS.
      let isSameOrigin = false;
      try {
        const requestOrigin = new URL(`${req.protocol}://${req.get('host')}`).origin;
        isSameOrigin = parsedOrigin.origin === requestOrigin;
      } catch {
        // Некорректный Host не считается same-origin.
      }
      callback(null, isSameOrigin || allowedOrigins.has(parsedOrigin.origin));
    },
  })(req, res, next);
}

app.set('trust proxy', process.env.TRUST_PROXY === 'true');
app.use(helmet({ contentSecurityPolicy: { directives: { imgSrc: ["'self'", 'https:', 'data:'] } } }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '100kb', strict: true }));

app.use('/api', corsForRequest);
app.get('/api/health', healthController.health);
app.get('/api/ready', healthController.ready);

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api/car-photos', require('./routes/carPhotoRoutes'));
app.use('/api/cars', require('./routes/carRoutes'));
app.use('/api/requests', require('./routes/requestRoutes'));
app.use('/api', require('./routes/referenceRoutes')); // /brands, /body-types, /stats

app.use(express.static(path.join(__dirname, '..', 'public')));
app.get(['/catalog', '/cabinet'], (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});


app.use(notFound);
app.use(errorHandler);

module.exports = app;
