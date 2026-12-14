import assert from 'node:assert/strict';
import test from 'node:test';
import { createShutdown } from '../../src/lifecycle.js';

test('shutdown прекращает приём запросов, закрывает pool и пишет итоговый лог', async () => {
  const calls = [];
  const server = {
    close(cb) {
      calls.push('server.close');
      cb();
    },
  };
  const pool = {
    async end() {
      calls.push('pool.end');
    },
  };
  const logger = {
    info(event, fields) {
      calls.push(`${event}:${fields.signal}`);
    },
  };

  const shutdown = createShutdown({ server, pool, logger, timeoutMs: 500 });
  await shutdown('SIGTERM');

  assert.deepEqual(calls, [
    'shutdown_started:SIGTERM',
    'server.close',
    'pool.end',
    'shutdown_completed:SIGTERM',
  ]);
});

test('повторный shutdown возвращает тот же promise и не закрывает ресурсы дважды', async () => {
  let serverCloses = 0;
  let poolEnds = 0;
  const server = {
    close(cb) {
      serverCloses += 1;
      setTimeout(cb, 15);
    },
  };
  const pool = {
    async end() {
      poolEnds += 1;
    },
  };

  const shutdown = createShutdown({ server, pool, timeoutMs: 500 });
  const first = shutdown('SIGINT');
  const second = shutdown('SIGTERM');
  assert.equal(first, second);

  await Promise.all([first, second]);
  assert.equal(serverCloses, 1);
  assert.equal(poolEnds, 1);
});

test('shutdown завершается ошибкой после ограниченного таймаута', async () => {
  const hungServer = {
    close() {
      // Намеренно не вызываем callback для имитации зависшего соединения
    },
  };
  const pool = { async end() {} };
  const shutdown = createShutdown({ server: hungServer, pool, timeoutMs: 25 });
  await assert.rejects(() => shutdown('SIGTERM'), /Таймаут/);
});
