const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');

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
const User = require('../src/models/userModel');
const Request = require('../src/models/requestModel');
const UserAvatar = require('../src/models/userAvatarModel');
const catalog = require('../db/catalog.json');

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

test('all demo cars have complete detail fields and individual descriptions', () => {
  assert.equal(catalog.length, 50);
  assert.equal(new Set(catalog.map((car) => car.description)).size, 50);
  for (const car of catalog) {
    assert.ok(car.description.length >= 180, `${car.brand} ${car.model} needs a detailed description`);
    for (const field of ['transmission', 'drive_type', 'doors', 'seats', 'color', 'trim',
      'torque_nm', 'acceleration_seconds', 'top_speed_kmh', 'warranty_months']) {
      assert.notEqual(car[field], null, `${car.brand} ${car.model} is missing ${field}`);
      assert.notEqual(car[field], undefined, `${car.brand} ${car.model} is missing ${field}`);
    }
    assert.ok(car.specifications.some((item) => item.name === 'Клиренс'));
    assert.ok(car.specifications.some((item) => item.name === 'Объём багажника'));
  }
  assert.equal(catalog.filter((car) => car.specifications.length > 2).length, 25);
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

test('the account avatar is the only cabinet control in the header', async () => {
  const response = await fetch(`${baseUrl}/`);
  const html = await response.text();
  assert.match(html, /id="header-account"[^>]*href="\/cabinet"/);
  assert.doesNotMatch(html, /id="nav-cabinet"/);
});

test('the storefront vehicle illustration is served locally', async () => {
  const response = await fetch(`${baseUrl}/img/hero-car.svg`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /image\/svg\+xml/);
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

test('purchase requests require a signed-in customer and a car', async () => {
  const response = await fetch(`${baseUrl}/api/requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Иван Иванов', phone: '77001234567', type: 'purchase' }),
  });
  assert.equal(response.status, 400);
  assert.match((await response.json()).message, /войдите в аккаунт и выберите автомобиль/i);
});

test('signed-in customers can open an additional support conversation', async () => {
  const originals = { findById: User.findById, openSupport: Request.openSupport };
  User.findById = async () => ({ id: 8, role: 'user', full_name: 'Айжан', phone: '77001234567', email: 'aizhan@example.kz' });
  Request.openSupport = async (user, message, newConversation) => {
    assert.equal(user.id, 8);
    assert.equal(message, 'Помогите с заявкой');
    assert.equal(newConversation, true);
    return { id: 42, user_id: user.id, type: 'support' };
  };
  try {
    const token = jwt.sign({ id: 8 }, testSecret, { expiresIn: '2h' });
    const response = await fetch(`${baseUrl}/api/requests/support`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Помогите с заявкой', new_conversation: true }),
    });
    assert.equal(response.status, 201);
    assert.equal((await response.json()).type, 'support');
  } finally {
    User.findById = originals.findById;
    Request.openSupport = originals.openSupport;
  }
});

test('registration preserves plus tags and dots in email addresses', async () => {
  const originals = { findByEmail: User.findByEmail, findByPhone: User.findByPhone, create: User.create };
  User.findByEmail = async (email) => {
    assert.equal(email, 'first.last+sales@gmail.com');
    return null;
  };
  User.findByPhone = async () => [];
  User.create = async (user) => ({ id: 19, ...user, role: 'user' });
  try {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'Айжан Садыкова',
        email: 'first.last+sales@gmail.com',
        phone: '77001112233',
        password: 'Smartavto123',
      }),
    });
    assert.equal(response.status, 201);
    assert.equal((await response.json()).user.email, 'first.last+sales@gmail.com');
  } finally {
    User.findByEmail = originals.findByEmail;
    User.findByPhone = originals.findByPhone;
    User.create = originals.create;
  }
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
  const original = User.findById;
  User.findById = async () => ({ id: 1, role: 'admin' });
  try {
    const token = jwt.sign({ id: 1 }, testSecret, { expiresIn: '2h' });
    const response = await fetch(`${baseUrl}/api/requests?status=unknown`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await response.json();
    assert.equal(response.status, 400);
    assert.equal(data.code, 'VALIDATION_ERROR');
  } finally {
    User.findById = original;
  }
});

test('admin can find users by a partial normalized phone and assign an operator role', async () => {
  const originals = { findById: User.findById, searchByPhone: User.searchByPhone, updateRole: User.updateRole };
  User.findById = async () => ({ id: 1, role: 'admin' });
  User.searchByPhone = async (phone) => {
    assert.equal(phone, '7705');
    return [{ id: 9, full_name: 'Айжан', email: 'aizhan@example.kz', phone: '77053961638', role: 'user', is_blocked: false }];
  };
  User.updateRole = async (id, role, actorId) => {
    assert.equal(id, 9);
    assert.equal(role, 'operator');
    assert.equal(actorId, 1);
    return { outcome: 'updated', user: { id, full_name: 'Айжан', phone: '77001234567', role } };
  };
  try {
    const token = jwt.sign({ id: 1 }, testSecret, { expiresIn: '2h' });
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const lookup = await fetch(`${baseUrl}/api/admin/users?phone=%2B7%20705`, { headers });
    assert.equal(lookup.status, 200);
    const matches = await lookup.json();
    assert.equal(matches.users.length, 1);
    assert.equal(matches.users[0].role, 'user');

    const updated = await fetch(`${baseUrl}/api/admin/users/9/role`, {
      method: 'PATCH', headers, body: JSON.stringify({ role: 'operator' }),
    });
    assert.equal(updated.status, 200);
    assert.equal((await updated.json()).user.role, 'operator');
  } finally {
    Object.assign(User, originals);
  }
});

test('admin can open a user, edit profile data, and block the account', async () => {
  const originals = {
    findById: User.findById,
    findAdminDetails: User.findAdminDetails,
    updateProfile: User.updateProfile,
    setBlocked: User.setBlocked,
  };
  User.findById = async () => ({ id: 1, role: 'admin' });
  User.findAdminDetails = async (id) => ({
    id: Number(id), full_name: 'Айжан', email: 'aizhan@example.kz', phone: '77053961638',
    role: 'user', is_blocked: false, requests: [],
  });
  User.updateProfile = async (id, profile) => ({ id: Number(id), ...profile, role: 'user' });
  User.setBlocked = async (id, isBlocked, reason, actorId) => {
    assert.equal(Number(id), 9);
    assert.equal(isBlocked, true);
    assert.equal(reason, 'Спам');
    assert.equal(actorId, 1);
    return { outcome: 'updated', user: { id: 9, is_blocked: true } };
  };
  try {
    const token = jwt.sign({ id: 1 }, testSecret, { expiresIn: '2h' });
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const details = await fetch(`${baseUrl}/api/admin/users/9`, { headers });
    assert.equal(details.status, 200);
    assert.equal((await details.json()).user.id, 9);

    const profile = await fetch(`${baseUrl}/api/admin/users/9/profile`, {
      method: 'PATCH', headers,
      body: JSON.stringify({ full_name: 'Айжан Нур', email: 'aizhan.nur@example.kz', phone: '+7 705 396 16 38' }),
    });
    assert.equal(profile.status, 200);
    assert.equal((await profile.json()).user.phone, '77053961638');

    const blocked = await fetch(`${baseUrl}/api/admin/users/9/block`, {
      method: 'PATCH', headers, body: JSON.stringify({ is_blocked: true, reason: 'Спам' }),
    });
    assert.equal(blocked.status, 200);
    assert.equal((await blocked.json()).user.is_blocked, true);
  } finally {
    Object.assign(User, originals);
  }
});

test('blocked accounts cannot use an existing session', async () => {
  const original = User.findById;
  User.findById = async () => ({ id: 8, role: 'user', is_blocked: true });
  try {
    const token = jwt.sign({ id: 8 }, testSecret, { expiresIn: '2h' });
    const response = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(response.status, 403);
    assert.match((await response.json()).message, /заблокирована/i);
  } finally {
    User.findById = original;
  }
});

test('operators can accept, update, and answer their own request only', async () => {
  const originals = {
    findById: User.findById,
    requestFindById: Request.findById,
    assignOperator: Request.assignOperator,
    updateStatus: Request.updateStatus,
    markMessagesRead: Request.markMessagesRead,
    addMessage: Request.addMessage,
  };
  User.findById = async () => ({ id: 4, role: 'operator' });
  Request.assignOperator = async (id, operatorId) => {
    assert.equal(Number(id), 21);
    assert.equal(operatorId, 4);
    return { outcome: 'assigned', request: { id: 21, assigned_operator_id: 4, status: 'in_progress' } };
  };
  Request.findById = async (id) => Number(id) === 21
    ? { id: 21, user_id: 8, assigned_operator_id: 4, status: 'in_progress' }
    : { id: 22, user_id: 9, assigned_operator_id: 5, status: 'in_progress' };
  Request.updateStatus = async (id, status) => ({ id: Number(id), status });
  Request.markMessagesRead = async () => 2;
  Request.addMessage = async (id, senderId, role, message) => ({ id: 7, request_id: Number(id), sender_user_id: senderId, sender_role: role, message });
  try {
    const token = jwt.sign({ id: 4 }, testSecret, { expiresIn: '2h' });
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const accepted = await fetch(`${baseUrl}/api/requests/21/assign`, { method: 'POST', headers });
    assert.equal(accepted.status, 200);
    assert.equal((await accepted.json()).request.assigned_operator_id, 4);

    const read = await fetch(`${baseUrl}/api/requests/21/read`, { method: 'POST', headers });
    assert.equal(read.status, 200);
    assert.deepEqual(await read.json(), { marked_read: 2 });

    const otherRead = await fetch(`${baseUrl}/api/requests/22/read`, { method: 'POST', headers });
    assert.equal(otherRead.status, 403);

    const status = await fetch(`${baseUrl}/api/requests/21/status`, {
      method: 'PATCH', headers, body: JSON.stringify({ status: 'done' }),
    });
    assert.equal(status.status, 200);
    assert.equal((await status.json()).status, 'done');

    const reply = await fetch(`${baseUrl}/api/requests/21/messages`, {
      method: 'POST', headers, body: JSON.stringify({ message: 'Здравствуйте' }),
    });
    assert.equal(reply.status, 201);

    const other = await fetch(`${baseUrl}/api/requests/22/messages`, {
      method: 'POST', headers, body: JSON.stringify({ message: 'Ответ' }),
    });
    assert.equal(other.status, 403);
  } finally {
    Request.findById = originals.requestFindById;
    Request.assignOperator = originals.assignOperator;
    Request.updateStatus = originals.updateStatus;
    Request.markMessagesRead = originals.markMessagesRead;
    Request.addMessage = originals.addMessage;
    User.findById = originals.findById;
  }
});

test('operators can work with customer requests but cannot assign account roles', async () => {
  const originals = { findById: User.findById, findByPhone: User.findByPhone, findAll: Request.findAll };
  User.findById = async () => ({ id: 4, role: 'operator' });
  User.findByPhone = async () => { throw new Error('Operator must not search users'); };
  const queueFilters = [];
  Request.findAll = async (status) => { queueFilters.push(status); return []; };
  try {
    const token = jwt.sign({ id: 4 }, testSecret, { expiresIn: '2h' });
    const headers = { Authorization: `Bearer ${token}` };
    const requests = await fetch(`${baseUrl}/api/requests`, { headers });
    assert.equal(requests.status, 200);
    assert.deepEqual(await requests.json(), []);
    for (const status of ['active', 'closed']) {
      const filtered = await fetch(`${baseUrl}/api/requests?status=${status}`, { headers });
      assert.equal(filtered.status, 200);
      assert.deepEqual(await filtered.json(), []);
    }
    assert.deepEqual(queueFilters, [undefined, 'active', 'closed']);

    const forbidden = await fetch(`${baseUrl}/api/admin/users?phone=77001234567`, { headers });
    assert.equal(forbidden.status, 403);
  } finally {
    Object.assign(User, originals);
  }
});

test('users can sign in with a normalized phone number', async () => {
  const originalQuery = db.query;
  const passwordHash = await bcrypt.hash('password1', 4);
  let queryParams;
  db.query = async (_text, params) => {
    queryParams = params;
    return { rows: [{ id: 8, full_name: 'Айжан', email: 'aizhan@example.kz', phone: '77001234567', role: 'user', password_hash: passwordHash }] };
  };
  try {
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: '+7 (700) 123-45-67', password: 'password1' }),
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).user.phone, '77001234567');
    assert.deepEqual(queryParams, ['77001234567']);
  } finally {
    db.query = originalQuery;
  }
});

test('users can update their profile without changing role', async () => {
  const originals = { findById: User.findById, updateProfile: User.updateProfile };
  User.findById = async () => ({ id: 8, role: 'user' });
  User.updateProfile = async (id, data) => ({ id, ...data, role: 'user' });
  try {
    const token = jwt.sign({ id: 8 }, testSecret, { expiresIn: '2h' });
    const response = await fetch(`${baseUrl}/api/auth/me`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ full_name: 'Айжан Нур', email: 'aizhan.nur@example.kz', phone: '+7 700 123 45 67' }),
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.user.phone, '77001234567');
    assert.equal(data.user.role, 'user');
  } finally {
    Object.assign(User, originals);
  }
});

test('customers can view and reply to their own requests, not other users requests', async () => {
  const originals = {
    findById: User.findById,
    requestFindById: Request.findById,
    findAll: Request.findAll,
    findMessages: Request.findMessages,
    markMessagesRead: Request.markMessagesRead,
    addMessage: Request.addMessage,
  };
  User.findById = async () => ({ id: 8, role: 'user' });
  Request.findAll = async (_status, userId) => {
    assert.equal(userId, 8);
    return [{ id: 21, user_id: 8 }];
  };
  Request.findById = async (id) => Number(id) === 21 ? { id: 21, user_id: 8 } : { id: 22, user_id: 9 };
  Request.findMessages = async () => [{ id: 1, sender_user_id: 8, message: 'Уточните комплектацию', read_at: null }];
  let markedRead;
  Request.markMessagesRead = async (id, readerId) => {
    markedRead = [Number(id), readerId];
    return 1;
  };
  Request.addMessage = async (id, senderId, role, message) => ({ id: 2, request_id: Number(id), sender_user_id: senderId, sender_role: role, message });
  try {
    const token = jwt.sign({ id: 8 }, testSecret, { expiresIn: '2h' });
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const mine = await fetch(`${baseUrl}/api/requests/mine`, { headers });
    assert.equal(mine.status, 200);
    assert.equal((await mine.json())[0].id, 21);

    const thread = await fetch(`${baseUrl}/api/requests/21/messages`, { headers });
    assert.equal(thread.status, 200);
    assert.equal((await thread.json())[0].read_at, null);
    const read = await fetch(`${baseUrl}/api/requests/21/read`, { method: 'POST', headers });
    assert.equal(read.status, 200);
    assert.deepEqual(await read.json(), { marked_read: 1 });
    assert.deepEqual(markedRead, [21, 8]);
    const reply = await fetch(`${baseUrl}/api/requests/21/messages`, {
      method: 'POST', headers, body: JSON.stringify({ message: 'Спасибо, уточню.' }),
    });
    assert.equal(reply.status, 201);

    const forbidden = await fetch(`${baseUrl}/api/requests/22/messages`, { headers });
    assert.equal(forbidden.status, 403);
    const forbiddenRead = await fetch(`${baseUrl}/api/requests/22/read`, { method: 'POST', headers });
    assert.equal(forbiddenRead.status, 403);
  } finally {
    User.findById = originals.findById;
    Request.findById = originals.requestFindById;
    Request.findAll = originals.findAll;
    Request.findMessages = originals.findMessages;
    Request.markMessagesRead = originals.markMessagesRead;
    Request.addMessage = originals.addMessage;
  }
});

test('the last administrator cannot be demoted', async () => {
  const originals = { findById: User.findById, updateRole: User.updateRole };
  User.findById = async () => ({ id: 1, role: 'admin' });
  User.updateRole = async () => ({ outcome: 'last_admin' });
  try {
    const token = jwt.sign({ id: 1 }, testSecret, { expiresIn: '2h' });
    const response = await fetch(`${baseUrl}/api/admin/users/1/role`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'operator' }),
    });
    const data = await response.json();
    assert.equal(response.status, 409);
    assert.match(data.message, /последнего администратора/i);
  } finally {
    Object.assign(User, originals);
  }
});

test('protected admin routes reject missing and invalid JWTs', async () => {
  const missing = await fetch(`${baseUrl}/api/requests`);
  assert.equal(missing.status, 401);

  const invalid = await fetch(`${baseUrl}/api/requests`, {
    headers: { Authorization: 'Bearer not-a-valid-token' },
  });
  assert.equal(invalid.status, 401);
});

test('avatar upload, display, and removal use authenticated API routes', async () => {
  const originals = {
    findById: User.findById,
    save: UserAvatar.save,
    findByUserId: UserAvatar.findByUserId,
    remove: UserAvatar.remove,
  };
  const avatarBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  let saved;
  let removedUserId;
  User.findById = async (id) => ({
    id: Number(id), role: 'user', is_blocked: false,
    full_name: 'Айжан', avatar_url: '/api/users/8/avatar?v=123',
  });
  UserAvatar.save = async (id, avatar) => { saved = { id, ...avatar }; };
  UserAvatar.findByUserId = async (id) => Number(id) === 8
    ? { content_type: 'image/png', content: avatarBytes } : null;
  UserAvatar.remove = async (id) => { removedUserId = id; return true; };
  try {
    const unauthorized = await fetch(`${baseUrl}/api/auth/me/avatar`, { method: 'DELETE' });
    assert.equal(unauthorized.status, 401);

    const token = jwt.sign({ id: 8 }, testSecret, { expiresIn: '2h' });
    const form = new FormData();
    form.append('avatar', new Blob([avatarBytes], { type: 'image/png' }), 'avatar.png');
    const uploaded = await fetch(`${baseUrl}/api/auth/me/avatar`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form,
    });
    assert.equal(uploaded.status, 200);
    assert.equal((await uploaded.json()).user.avatar_url, '/api/users/8/avatar?v=123');
    assert.equal(saved.id, 8);
    assert.equal(saved.contentType, 'image/png');
    assert.deepEqual(saved.content, avatarBytes);

    const displayed = await fetch(`${baseUrl}/api/users/8/avatar`);
    assert.equal(displayed.status, 200);
    assert.equal(displayed.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await displayed.arrayBuffer()), avatarBytes);

    const removed = await fetch(`${baseUrl}/api/auth/me/avatar`, {
      method: 'DELETE', headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(removed.status, 200);
    assert.equal(removedUserId, 8);
  } finally {
    Object.assign(User, { findById: originals.findById });
    Object.assign(UserAvatar, originals);
  }
});

test('avatar upload rejects a file whose bytes do not match its image type', async () => {
  const originals = { findById: User.findById, save: UserAvatar.save };
  User.findById = async () => ({ id: 8, role: 'user', is_blocked: false });
  let saved = false;
  UserAvatar.save = async () => { saved = true; };
  try {
    const token = jwt.sign({ id: 8 }, testSecret, { expiresIn: '2h' });
    const form = new FormData();
    form.append('avatar', new Blob(['not an image'], { type: 'image/png' }), 'avatar.png');
    const response = await fetch(`${baseUrl}/api/auth/me/avatar`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form,
    });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, 'BAD_REQUEST');
    assert.equal(saved, false);
  } finally {
    User.findById = originals.findById;
    UserAvatar.save = originals.save;
  }
});

test('inverted price ranges return a validation error', async () => {
  const response = await fetch(`${baseUrl}/api/cars?minPrice=200&maxPrice=100`);
  const data = await response.json();
  assert.equal(response.status, 400);
  assert.equal(data.code, 'VALIDATION_ERROR');
});

test('catalog accepts and sanitizes the expanded filters and sort options', async () => {
  const originalFindAll = Car.findAll;
  let received;
  Car.findAll = async (filters) => { received = filters; return []; };
  try {
    const response = await fetch(`${baseUrl}/api/cars?fuel=electric&transmission=automatic&condition=used&drive_type=awd&minYear=2019&maxYear=2025&minMileage=10000&maxMileage=80000&sort=horsepower_desc`);
    assert.equal(response.status, 200);
    assert.deepEqual(received, {
      fuel: 'electric', transmission: 'automatic', condition: 'used', drive_type: 'awd',
      minYear: 2019, maxYear: 2025, minMileage: 10000, maxMileage: 80000,
      sort: 'horsepower_desc',
    });
  } finally {
    Car.findAll = originalFindAll;
  }
});

test('inverted year and mileage ranges return validation errors', async () => {
  for (const params of ['minYear=2025&maxYear=2020', 'minMileage=80000&maxMileage=10000']) {
    const response = await fetch(`${baseUrl}/api/cars?${params}`);
    const data = await response.json();
    assert.equal(response.status, 400);
    assert.equal(data.code, 'VALIDATION_ERROR');
  }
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

test('catalog model applies the new filters with parameterized SQL and selected sorting', async () => {
  const originalQuery = db.query;
  let queryText;
  let queryParams;
  db.query = async (text, params) => {
    queryText = text;
    queryParams = params;
    return { rows: [] };
  };

  try {
    await Car.findAll({
      fuel: 'electric', transmission: 'automatic', condition: 'used', drive_type: 'awd',
      minYear: 2019, maxYear: 2025, minMileage: 10000, maxMileage: 80000,
      sort: 'horsepower_desc',
    });
  } finally {
    db.query = originalQuery;
  }

  for (const column of ['c.fuel', 'c.transmission', 'c.vehicle_condition', 'c.drive_type',
    'c.year >=', 'c.year <=', 'c.mileage >=', 'c.mileage <=']) assert.ok(queryText.includes(column));
  assert.match(queryText, /ORDER BY c\.horsepower DESC NULLS LAST, c\.price ASC/);
  assert.deepEqual(queryParams, ['electric', 'automatic', 'used', 'awd', 2019, 2025, 10000, 80000]);
});
