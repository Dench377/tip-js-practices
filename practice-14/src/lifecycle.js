export function createShutdown({ server, pool, logger, timeoutMs = 10000 } = {}) {
  let activeShutdown = null;

  return function shutdown(signal = 'SIGTERM') {
    if (activeShutdown) {
      return activeShutdown;
    }

    activeShutdown = (async () => {
      logger?.info?.('shutdown_started', { signal });

      let timerId;
      const timeoutPromise = new Promise((_, reject) => {
        timerId = setTimeout(() => {
          reject(new Error(`Таймаут завершения работы (${timeoutMs} мс).`));
        }, timeoutMs);
        timerId.unref?.();
      });

      const closeResources = (async () => {
        if (server && typeof server.close === 'function') {
          await new Promise((resolve, reject) => {
            server.close((error) => (error ? reject(error) : resolve()));
          });
        }
        if (pool && typeof pool.end === 'function') {
          await pool.end();
        }
        logger?.info?.('shutdown_completed', { signal });
      })();

      try {
        await Promise.race([closeResources, timeoutPromise]);
      } finally {
        clearTimeout(timerId);
      }
    })();

    return activeShutdown;
  };
}
