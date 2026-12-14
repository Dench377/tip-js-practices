# Эксплуатационная памятка

## Запуск

1. Скопировать `.env.example` в `.env` и заполнить пароль БД (`DATABASE_URL`, `POSTGRES_PASSWORD`).
2. Для локального запуска (PostgreSQL 18 запущена локально):
   ```powershell
   npm.cmd ci
   npm.cmd run db:prepare   # только для новой пустой БД
   npm.cmd start
   ```
3. Для контейнерного запуска (при установленном Docker Engine + Compose v2):
   ```bash
   docker compose up --build -d
   ```

## Проверка состояния

- **Liveness:** `GET http://127.0.0.1:5505/health/live` → `200 {"status":"ok"}`.
- **Readiness:** `GET http://127.0.0.1:5505/health/ready` → `200 {"status":"ready","version":"1.0.0"}` (или `503` при отказе БД).
- **Smoke:** `npm.cmd run smoke` проверяет `/health/live`, `/health/ready` и `GET /api/tasks`.
- **Контейнеры:** `docker compose ps` (состояние `healthy` у сервисов `db` и `api`) и `docker compose logs --tail=50 api`.

## Остановка

- Локально: `Ctrl+C` (`SIGINT`) или `SIGTERM` — сервер закрывает новые подключения, дожидается активных запросов и вызывает `pool.end()` в пределах 10 секунд.
- Контейнеры (данные сохраняются в named volume `postgres_data`):
  ```bash
  docker compose down
  ```

> **Внимание:** команда `docker compose down -v` безвозвратно удаляет volume базы данных; использовать её разрешено только для осознанной полной очистки учебного стенда.

## Резервирование и восстановление

- Создание логической резервной копии:
  ```powershell
  pg_dump -h 127.0.0.1 -p 5432 -U tip_app -d tip_tasks -F c -f backup_tip_tasks.dump
  ```
- Восстановление в пустую базу:
  ```powershell
  pg_restore -h 127.0.0.1 -p 5432 -U tip_app -d tip_tasks backup_tip_tasks.dump
  ```

## Диагностика

| Симптом                                             | Проверка                                                       | Безопасное действие                                                               |
| --------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| API не стартует с ошибкой конфигурации              | Проверить stderr при запуске                                   | Задать обязательный `DATABASE_URL`; в `production` отключить `ENABLE_DEBUG_RESET` |
| `/health/live` = `200`, `/health/ready` = `503`     | Проверить службу `postgresql-x64-18` или `docker compose ps`   | Перезапустить PostgreSQL; процесс API не перезапускать                            |
| Ошибка `EADDRINUSE` на порту `5505`                 | Проверить занятые порты `Get-NetTCPConnection -LocalPort 5505` | Остановить старый процесс Node или изменить `API_PORT`                            |
| Клиент не видит заголовок `X-Request-Id` в браузере | Проверить `Access-Control-Expose-Headers` в ответе             | Убедиться, что запущена актуальная сборка `src/app.js` версии `1.0.0`             |

## Известные ограничения

- Пагинация и авторизация пользователей не входят в релиз `1.0.0`.
- Аварийный маршрут `/api/debug/reset` предназначен только для стендов разработки и жёстко запрещён при `NODE_ENV=production`.
