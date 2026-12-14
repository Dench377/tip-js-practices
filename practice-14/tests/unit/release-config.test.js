import assert from 'node:assert/strict';
import test from 'node:test';
import { readConfig } from '../../src/config.js';

const validBase = {
  DATABASE_URL: 'postgresql://tip_app:pass@127.0.0.1:5432/tip_tasks',
};

test('readConfig читает API_HOST и отклоняет пробельное значение', () => {
  assert.equal(readConfig({ ...validBase, API_HOST: '0.0.0.0' }).host, '0.0.0.0');
  assert.equal(readConfig(validBase).host, '127.0.0.1');
  for (const badHost of ['', '   ', '127.0.0.1 ', 'local host', 'a'.repeat(256)]) {
    assert.throws(() => readConfig({ ...validBase, API_HOST: badHost }), /API_HOST/, badHost);
  }
});

test('readConfig применяет безопасные значения NODE_ENV, LOG_LEVEL и RELEASE_VERSION', () => {
  const defaults = readConfig(validBase);
  assert.equal(defaults.environment, 'development');
  assert.equal(defaults.logLevel, 'info');
  assert.equal(defaults.releaseVersion, '0.0.0-local');

  const custom = readConfig({
    ...validBase,
    NODE_ENV: 'production',
    LOG_LEVEL: 'warn',
    RELEASE_VERSION: '1.0.0-rc.1',
  });
  assert.equal(custom.environment, 'production');
  assert.equal(custom.logLevel, 'warn');
  assert.equal(custom.releaseVersion, '1.0.0-rc.1');
});

test('readConfig отклоняет неизвестные environment, log level и release version', () => {
  assert.throws(() => readConfig({ ...validBase, NODE_ENV: 'staging' }), /NODE_ENV/);
  assert.throws(() => readConfig({ ...validBase, LOG_LEVEL: 'trace' }), /LOG_LEVEL/);
  for (const badVer of ['', '1.0.0 beta', 'v1/0', 'a'.repeat(65)]) {
    assert.throws(
      () => readConfig({ ...validBase, RELEASE_VERSION: badVer }),
      /RELEASE_VERSION/,
      badVer,
    );
  }
});

test('readConfig запрещает ENABLE_DEBUG_RESET=true в production', () => {
  assert.throws(
    () =>
      readConfig({
        ...validBase,
        NODE_ENV: 'production',
        ENABLE_DEBUG_RESET: 'true',
      }),
    /ENABLE_DEBUG_RESET/,
  );
  assert.equal(
    readConfig({
      ...validBase,
      NODE_ENV: 'production',
      ENABLE_DEBUG_RESET: 'false',
    }).enableDebugReset,
    false,
  );
});
