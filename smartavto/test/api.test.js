const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const testSecret = 'smartavto-test-secret-that-is-long-enough';
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = testSecret;
process.env.DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:5432/smartavto_test';
process.env.CORS_ORIGINS = 'https://trusted.example';
process.env.DB_SSL = 'false';

const app = require('../src/app');
const db = require('../src/config/db');
const { pool } = require('../src/config/db');
const Car = require('../src/models/carModel');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test('health endpoint responds without database access', async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
});

test('readiness check reports a database outage as 503', async () => {
  const response = await fetch(`${baseUrl}/api/ready`);
  const data = await response.json();
  assert.equal(response.status, 503);
  assert.equal(data.code, 'DATABASE_UNAVAILABLE');
});

test('same-origin site requests receive CORS permission automatically', async () => {
  const response = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: baseUrl },
  });
  assert.equal(response.headers.get('access-control-allow-origin'), baseUrl);
});

test('the static storefront is served by the same Express app', async () => {
  const response = await fetch(`${baseUrl}/`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/html/);
});

test('configured external origins receive CORS permission', async () => {
  const response = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: 'https://trusted.example' },
  });
  assert.equal(response.headers.get('access-control-allow-origin'), 'https://trusted.example');
});

test('untrusted external origins do not receive CORS permission', async () => {
  const response = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: 'https://attacker.example' },
  });
  assert.equal(response.headers.get('access-control-allow-origin'), null);
});

test('CORS preflight permits JSON and bearer-token headers for trusted origins', async () => {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://trusted.example',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization,content-type',
    },
  });
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), 'https://trusted.example');
  assert.match(response.headers.get('access-control-allow-headers'), /Authorization/i);
});

test('invalid registration data returns a structured 400 response', async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ full_name: [], email: 4, password: {} }),
  });
  const data = await response.json();
  assert.equal(response.status, 400);
  assert.equal(data.code, 'VALIDATION_ERROR');
  assert.ok(data.errors.length >= 3);
});

test('password validation accounts for bcrypt UTF-8 byte limits', async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      full_name: 'Иван Иванов',
      email: 'ivan@example.kz',
      password: `a1${'я'.repeat(36)}`,
    }),
  });
  const data = await response.json();
  assert.equal(response.status, 400);
  assert.ok(data.errors.some((error) => error.message.includes('72 байта')));
});

test('request validation rejects phone numbers without enough digits', async () => {
  const response = await fetch(`${baseUrl}/api/requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Иван Иванов', phone: '--------------', type: 'purchase' }),
  });
  const data = await response.json();
  assert.equal(response.status, 400);
  assert.equal(data.code, 'VALIDATION_ERROR');
});

test('invalid JSON returns a client error instead of an internal error', async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"full_name":',
  });
  const data = await response.json();
  assert.equal(response.status, 400);
  assert.equal(data.code, 'INVALID_JSON');
});

test('oversized JSON bodies are rejected with 413', async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: `{"payload":"${'x'.repeat(101 * 1024)}"}`,
  });
  const data = await response.json();
  assert.equal(response.status, 413);
  assert.equal(data.code, 'PAYLOAD_TOO_LARGE');
});

test('malformed resource ids are rejected before database access', async () => {
  const response = await fetch(`${baseUrl}/api/cars/abc`);
  const data = await response.json();
  assert.equal(response.status, 400);
  assert.equal(data.code, 'VALIDATION_ERROR');
});

test('admin request status filters are validated before database access', async () => {
  const token = jwt.sign({ id: 1, role: 'admin' }, testSecret, { expiresIn: '2h' });
  const response = await fetch(`${baseUrl}/api/requests?status=unknown`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await response.json();
  assert.equal(response.status, 400);
  assert.equal(data.code, 'VALIDATION_ERROR');
});

test('protected admin routes reject missing and invalid JWTs', async () => {
  const missing = await fetch(`${baseUrl}/api/requests`);
  assert.equal(missing.status, 401);

  const invalid = await fetch(`${baseUrl}/api/requests`, {
    headers: { Authorization: 'Bearer not-a-valid-token' },
  });
  assert.equal(invalid.status, 401);
});

test('inverted price ranges return a validation error', async () => {
  const response = await fetch(`${baseUrl}/api/cars?minPrice=200&maxPrice=100`);
  const data = await response.json();
  assert.equal(response.status, 400);
  assert.equal(data.code, 'VALIDATION_ERROR');
});

test('a zero maximum price remains an active catalog filter', async () => {
  const originalQuery = db.query;
  let queryText;
  let queryParams;
  db.query = async (text, params) => {
    queryText = text;
    queryParams = params;
    return { rows: [] };
  };

  try {
    await Car.findAll({ minPrice: 0, maxPrice: 0 });
  } finally {
    db.query = originalQuery;
  }

  assert.match(queryText, /c\.price >= \$1/);
  assert.match(queryText, /c\.price <= \$2/);
  assert.deepEqual(queryParams, [0, 0]);
});
