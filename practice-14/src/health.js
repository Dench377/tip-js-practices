import { Router } from 'express';

export function createHealthRouter({ store, releaseVersion = '0.0.0-local' } = {}) {
  if (!store || typeof store.ping !== 'function') {
    throw new TypeError('Для health router требуется хранилище с методом ping.');
  }

  const router = Router({ caseSensitive: true });

  // Liveness проверяет только активность процесса и не обращается к БД
  router.get('/live', (req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  // Readiness проверяет готовность подключения к PostgreSQL
  router.get('/ready', async (req, res) => {
    try {
      const ok = await store.ping();
      if (!ok) {
        return res.status(503).json({ status: 'not_ready', version: releaseVersion });
      }
      return res.status(200).json({ status: 'ready', version: releaseVersion });
    } catch {
      return res.status(503).json({ status: 'not_ready', version: releaseVersion });
    }
  });

  return router;
}
