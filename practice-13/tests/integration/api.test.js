import assert from 'node:assert/strict';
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

function json(value, method = 'POST') {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  };
}

test('health подтверждает БД и не раскрывает Express', async () => {
  await withApi({ store: createFakeStore() }, async (origin) => {
    const { response, body } = await request(origin, '/api/health');
    assert.equal(response.status, 200);
    assert.deepEqual(body, { data: { status: 'ok', database: 'connected' } });
    assert.equal(response.headers.get('x-powered-by'), null);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  });
});

test('GET списка применяет четыре фильтра', async () => {
  await withApi({ store: createFakeStore() }, async (origin) => {
    const answer = await request(
      origin,
      '/api/tasks?completed=false&priority=high&categoryId=2&q=%D0%BC%D0%BE%D0%B4%D0%B5%D0%BB%D1%8C',
    );
    assert.equal(answer.response.status, 200);
    assert.deepEqual(
      answer.body.data.map((task) => task.id),
      [4],
    );
    assert.equal(answer.body.meta.total, 1);
  });
});

test('GET по id различает неверный, отсутствующий и существующий id', async () => {
  await withApi({ store: createFakeStore() }, async (origin) => {
    assert.equal((await request(origin, '/api/tasks/0')).response.status, 400);
    assert.equal((await request(origin, '/api/tasks/999')).response.status, 404);
    const found = await request(origin, '/api/tasks/4');
    assert.equal(found.response.status, 200);
    assert.equal(found.body.data.title, 'Подготовить модель задач');
  });
});

test('POST → PATCH → DELETE сохраняет контракт', async () => {
  await withApi({ store: createFakeStore() }, async (origin) => {
    const created = await request(
      origin,
      '/api/tasks',
      json({ title: '  Проверить тесты  ', priority: 'high', categoryId: 2 }),
    );
    assert.equal(created.response.status, 201);
    assert.equal(created.body.data.title, 'Проверить тесты');
    assert.equal(created.response.headers.get('location'), `/api/tasks/${created.body.data.id}`);

    const updated = await request(
      origin,
      `/api/tasks/${created.body.data.id}`,
      json({ completed: true }, 'PATCH'),
    );
    assert.equal(updated.response.status, 200);
    assert.equal(updated.body.data.completed, true);
    assert.equal(updated.body.data.title, 'Проверить тесты');

    const deleted = await request(origin, `/api/tasks/${created.body.data.id}`, {
      method: 'DELETE',
    });
    assert.equal(deleted.response.status, 204);
    assert.equal(deleted.body, null);
  });
});

test('debug reset доступен только при явном включении', async () => {
  await withApi({ store: createFakeStore() }, async (origin) => {
    assert.equal(
      (await request(origin, '/api/debug/reset', { method: 'POST' })).response.status,
      404,
    );
  });
  await withApi({ store: createFakeStore(), enableDebugReset: true }, async (origin) => {
    const answer = await request(origin, '/api/debug/reset', { method: 'POST' });
    assert.equal(answer.response.status, 200);
    assert.deepEqual(answer.body, { data: { reset: true, total: 3 } });
  });
});

test('POST отклоняет неверный media type, пустой и сломанный JSON', async () => {
  await withApi({ store: createFakeStore() }, async (origin) => {
    const wrongType = await request(origin, '/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: '{"title":"x","priority":"low","categoryId":1}',
    });
    assert.equal(wrongType.response.status, 415);
    assert.equal(wrongType.body.error.code, 'UNSUPPORTED_MEDIA_TYPE');

    const emptyBody = await request(origin, '/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '',
    });
    assert.equal(emptyBody.response.status, 400);
    assert.equal(emptyBody.body.error.code, 'INVALID_JSON');

    const brokenJson = await request(origin, '/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{title:',
    });
    assert.equal(brokenJson.response.status, 400);
    assert.equal(brokenJson.body.error.code, 'INVALID_JSON');
  });
});

test('валидация отклоняет неизвестное поле и несуществующую категорию без изменения данных', async () => {
  const store = createFakeStore();
  await withApi({ store }, async (origin) => {
    const before = (await store.listTasks()).length;
    const unknownField = await request(
      origin,
      '/api/tasks',
      json({ title: 'Задача', priority: 'low', categoryId: 1, extra: true }),
    );
    assert.equal(unknownField.response.status, 400);
    assert.equal(unknownField.body.error.code, 'VALIDATION_ERROR');
    assert.equal((await store.listTasks()).length, before);

    const missingCat = await request(
      origin,
      '/api/tasks',
      json({ title: 'Задача', priority: 'low', categoryId: 999 }),
    );
    assert.equal(missingCat.response.status, 400);
    assert.equal(missingCat.body.error.code, 'VALIDATION_ERROR');
    assert.equal((await store.listTasks()).length, before);
  });
});

test('405 содержит Allow, а OPTIONS возвращает CORS-заголовки', async () => {
  await withApi({ store: createFakeStore() }, async (origin) => {
    const putTasks = await request(origin, '/api/tasks', { method: 'PUT' });
    assert.equal(putTasks.response.status, 405);
    assert.equal(putTasks.body.error.code, 'METHOD_NOT_ALLOWED');
    assert.match(putTasks.response.headers.get('allow') ?? '', /GET.*POST/i);

    const options = await request(origin, '/api/tasks', { method: 'OPTIONS' });
    assert.equal(options.response.status, 204);
    assert.equal(options.response.headers.get('access-control-allow-origin'), '*');
    assert.match(options.response.headers.get('access-control-allow-methods') ?? '', /PATCH/);
  });
});

test('SQLSTATE внешнего ключа и соединения переводятся в безопасные ошибки API', async () => {
  const fkErrorStore = createFakeStore();
  fkErrorStore.createTask = async () => {
    const err = new Error('insert or update on table "tasks" violates foreign key constraint');
    err.code = '23503';
    throw err;
  };
  await withApi({ store: fkErrorStore }, async (origin) => {
    const answer = await request(
      origin,
      '/api/tasks',
      json({ title: 'Задача', priority: 'low', categoryId: 1 }),
    );
    assert.equal(answer.response.status, 400);
    assert.equal(answer.body.error.code, 'VALIDATION_ERROR');
    assert.equal(typeof answer.body.error.details?.categoryId, 'string');
  });

  const connErrorStore = createFakeStore();
  connErrorStore.listTasks = async () => {
    const err = new Error('connection terminated unexpectedly');
    err.code = '08006';
    throw err;
  };
  await withApi({ store: connErrorStore }, async (origin) => {
    const answer = await request(origin, '/api/tasks');
    assert.equal(answer.response.status, 503);
    assert.equal(answer.body.error.code, 'DATABASE_UNAVAILABLE');
  });
});

test('гонка удаления между requireTask и PATCH возвращает 404', async () => {
  const raceStore = createFakeStore();
  raceStore.updateTask = async () => null;
  await withApi({ store: raceStore }, async (origin) => {
    const answer = await request(origin, '/api/tasks/4', json({ title: 'Обновлено' }, 'PATCH'));
    assert.equal(answer.response.status, 404);
    assert.equal(answer.body.error.code, 'TASK_NOT_FOUND');
  });
});

test('Вариант 7: SQLSTATE и внутренние детали ошибки БД не попадают клиенту в 500 и 503', async () => {
  const secretLeak = 'SECRET_SQL_DETAIL: constraint tasks_category_id_fkey at 127.0.0.1:5432';
  const brokenStore = createFakeStore();
  brokenStore.listTasks = async () => {
    const err = new Error(secretLeak);
    err.code = '57P01';
    err.detail = 'internal pg detail';
    throw err;
  };
  brokenStore.listCategories = async () => {
    const err = new Error(secretLeak);
    err.code = '42P01';
    err.detail = 'internal table leak';
    throw err;
  };

  await withApi({ store: brokenStore }, async (origin) => {
    const unavailable = await request(origin, '/api/tasks');
    assert.equal(unavailable.response.status, 503);
    assert.equal(unavailable.body.error.code, 'DATABASE_UNAVAILABLE');
    assert.doesNotMatch(JSON.stringify(unavailable.body), /57P01|SECRET_SQL_DETAIL|internal pg/);

    const internal = await request(origin, '/api/categories');
    assert.equal(internal.response.status, 500);
    assert.equal(internal.body.error.code, 'INTERNAL_ERROR');
    assert.equal(internal.body.error.message, 'Внутренняя ошибка API.');
    assert.doesNotMatch(JSON.stringify(internal.body), /42P01|SECRET_SQL_DETAIL|internal table/);
  });
});
