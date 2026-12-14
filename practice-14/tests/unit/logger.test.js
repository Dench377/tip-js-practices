import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../../src/app.js';
import { createLogger } from '../../src/logger.js';
import { createFakeStore } from '../support/fake-store.js';
import { request, startServer } from '../support/http.js';

function memoryOutput() {
  const lines = [];
  return {
    lines,
    write(chunk) {
      lines.push(chunk);
    },
  };
}

test('logger пишет одну JSON-запись с обязательными полями', () => {
  const output = memoryOutput();
  const logger = createLogger({ level: 'info', output, clock: () => '2026-12-14T10:00:00.000Z' });
  logger.info('server_started', { port: 5505 });

  assert.equal(output.lines.length, 1);
  assert.equal(output.lines[0].endsWith('\n'), true);
  assert.equal(output.lines[0].trimEnd().includes('\n'), false);

  const parsed = JSON.parse(output.lines[0]);
  assert.deepEqual(parsed, {
    timestamp: '2026-12-14T10:00:00.000Z',
    level: 'info',
    event: 'server_started',
    port: 5505,
  });
});

test('logger отбрасывает события ниже настроенного уровня', () => {
  const output = memoryOutput();
  const logger = createLogger({ level: 'warn', output, clock: () => '2026-12-14T10:00:00.000Z' });
  logger.debug('dbg');
  logger.info('inf');
  logger.warn('wrn');
  logger.error('err');

  assert.equal(output.lines.length, 2);
  assert.equal(JSON.parse(output.lines[0]).level, 'warn');
  assert.equal(JSON.parse(output.lines[1]).level, 'error');
});

test('logger скрывает password, authorization, cookie и connectionString', () => {
  const output = memoryOutput();
  const logger = createLogger({ level: 'info', output, clock: () => '2026-12-14T10:00:00.000Z' });
  logger.info('config_loaded', {
    password: 'secret',
    nested: {
      Authorization: 'Bearer abc',
      Cookie: 'sid=123',
      connectionString: 'postgresql://tip_app:secret@db:5432/tip_tasks',
      safe: 'visible',
    },
  });

  const parsed = JSON.parse(output.lines[0]);
  assert.equal(parsed.password, '[REDACTED]');
  assert.equal(parsed.nested.Authorization, '[REDACTED]');
  assert.equal(parsed.nested.Cookie, '[REDACTED]');
  assert.equal(parsed.nested.connectionString, '[REDACTED]');
  assert.equal(parsed.nested.safe, 'visible');
});

test('requestLogger возвращает X-Request-Id и фиксирует метод, путь, статус и durationMs', async () => {
  const output = memoryOutput();
  const logger = createLogger({ level: 'info', output, clock: () => '2026-12-14T10:00:00.000Z' });
  const running = await startServer(createApp({ store: createFakeStore(), logger }));

  try {
    const { response } = await request(running.origin, '/api/tasks?q=secretQuery');
    assert.equal(response.status, 200);
    const requestId = response.headers.get('x-request-id');
    assert.ok(typeof requestId === 'string' && requestId.length > 0);

    const logEntry = JSON.parse(output.lines.at(-1));
    assert.equal(logEntry.event, 'http_request');
    assert.equal(logEntry.requestId, requestId);
    assert.equal(logEntry.method, 'GET');
    assert.equal(logEntry.path, '/api/tasks');
    assert.equal(logEntry.status, 200);
    assert.equal(typeof logEntry.durationMs, 'number');
  } finally {
    await running.close();
  }
});
