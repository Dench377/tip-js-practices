import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createApp } from '../../src/app.js';
import { createFakeStore } from '../support/fake-store.js';
import { request, startServer } from '../support/http.js';

async function withApi(options, run) {
  const running = await startServer(createApp(options));
  try {
    await run(running.origin);
  } finally {
    await running.close();
  }
}

test('GET /health/live отвечает 200 без обращения к PostgreSQL', async () => {
  const store = createFakeStore();
  store.ping = async () => {
    throw new Error('ping не должен вызываться для liveness');
  };
  await withApi({ store, releaseVersion: '1.0.0' }, async (origin) => {
    const { response, body } = await request(origin, '/health/live');
    assert.equal(response.status, 200);
    assert.deepEqual(body, { status: 'ok' });
  });
});

test('GET /health/ready отвечает 200 и сообщает версию при доступной базе', async () => {
  await withApi({ store: createFakeStore(), releaseVersion: '1.0.0' }, async (origin) => {
    const { response, body } = await request(origin, '/health/ready');
    assert.equal(response.status, 200);
    assert.deepEqual(body, { status: 'ready', version: '1.0.0' });
  });
});

test('GET /health/ready отвечает 503 без внутренних деталей при отказе базы', async () => {
  const store = createFakeStore();
  store.ping = async () => {
    const err = new Error('password authentication failed for user tip_app at 127.0.0.1');
    err.code = '28P01';
    throw err;
  };
  await withApi({ store, releaseVersion: '1.0.0' }, async (origin) => {
    const { response, body } = await request(origin, '/health/ready');
    assert.equal(response.status, 503);
    assert.deepEqual(body, { status: 'not_ready', version: '1.0.0' });
    assert.doesNotMatch(JSON.stringify(body), /28P01|password|tip_app|127\.0\.0\.1/);
  });
});

test('Вариант 9: compose.yaml описывает healthcheck сервиса api на /health/ready', async () => {
  const compose = await readFile(new URL('../../compose.yaml', import.meta.url), 'utf8');
  assert.match(compose, /\bapi:\s[\s\S]*\bhealthcheck:\s[\s\S]*\/health\/ready/);
});
