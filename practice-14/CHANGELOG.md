# История изменений

## 1.0.0

### Добавлено

- Расширенная валидация конфигурации среды (`API_HOST`, `NODE_ENV`, `LOG_LEVEL`, `RELEASE_VERSION`) с программным запретом `ENABLE_DEBUG_RESET=true` в `production`.
- Диагностические маршруты `/health/live` (независимая от БД проверка процесса) и `/health/ready` (проверка PostgreSQL и отдача версии без утечки деталей при `503`).
- Структурированное JSON-логирование с фильтрацией по уровням, сквозным заголовком `X-Request-Id` и маскированием `password`, `authorization`, `cookie`, `connectionString`.
- Идемпотентное завершение работы (`SIGINT`/`SIGTERM`) с закрытием HTTP-сервера и пула `pg` в пределах заданного таймаута.
- Конфигурация контейнеризации (`Dockerfile`, `compose.yaml` с healthcheck API по Варианту 9), smoke-проверка и CI-пайплайн GitHub Actions.
- 15 новых автоматических тестов релизного слоя и Варианта 9 (всего 56 локальных тестов + 1 DB-тест).

### Изменено

- Точка входа `src/server.js` переведена на структурированный JSON-журнал и единый обработчик `createShutdown`.
- Приложение `src/app.js` подключает `requestLogger`, `/health` до `/api` и разрешает `X-Request-Id` в CORS `Access-Control-Expose-Headers`.

### Исправлено

- Исправлен `tools/smoke.mjs`: убран неподдерживаемый параметр `?limit=1` на `/api/tasks`, вызывавший ошибку `400 INVALID_QUERY` при строгой валидации фильтров.
