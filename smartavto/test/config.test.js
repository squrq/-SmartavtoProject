const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getConfig } = require('../src/config/env');

const validConfig = {
  PORT: '3000',
  DATABASE_URL: 'postgresql://user:password@localhost:5432/smartavto',
  JWT_SECRET: 'a-unique-test-secret-that-is-long-enough',
  DB_SSL: 'false',
};

test('startup configuration accepts valid required values', () => {
  assert.deepEqual(getConfig(validConfig), { port: 3000 });
});

test('startup configuration rejects missing database credentials', () => {
  assert.throws(() => getConfig({ ...validConfig, DATABASE_URL: '' }), /DATABASE_URL/);
});

test('startup configuration rejects weak JWT secrets', () => {
  assert.throws(() => getConfig({ ...validConfig, JWT_SECRET: 'short-secret' }), /JWT_SECRET/);
});

test('startup configuration rejects invalid ports and pool sizes', () => {
  assert.throws(() => getConfig({ ...validConfig, PORT: '70000' }), /PORT/);
  assert.throws(() => getConfig({ ...validConfig, DB_POOL_MAX: '0' }), /DB_POOL_MAX/);
});
