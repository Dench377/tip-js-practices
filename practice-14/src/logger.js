import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';

const LEVEL_PRIORITY = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const SENSITIVE_KEYS = new Set(['password', 'authorization', 'cookie', 'connectionstring']);

function sanitizeValue(value, seen = new WeakSet()) {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (seen.has(value)) {
    return '[Circular]';
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, seen));
  }

  const clean = {};
  for (const [key, val] of Object.entries(value)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      clean[key] = '[REDACTED]';
    } else {
      clean[key] = sanitizeValue(val, seen);
    }
  }
  return clean;
}

export function createLogger({
  level = 'info',
  output = process.stdout,
  clock = () => new Date().toISOString(),
} = {}) {
  if (!Object.hasOwn(LEVEL_PRIORITY, level)) {
    throw new TypeError(`Неизвестный уровень логирования: ${level}`);
  }
  const minPriority = LEVEL_PRIORITY[level];

  function write(entryLevel, event, fields = {}) {
    if (LEVEL_PRIORITY[entryLevel] < minPriority) {
      return;
    }
    const cleanFields = fields && typeof fields === 'object' ? sanitizeValue(fields) : {};
    const record = {
      timestamp: clock(),
      level: entryLevel,
      event,
      ...cleanFields,
    };
    output.write(`${JSON.stringify(record)}\n`);
  }

  return {
    debug: (event, fields) => write('debug', event, fields),
    info: (event, fields) => write('info', event, fields),
    warn: (event, fields) => write('warn', event, fields),
    error: (event, fields) => write('error', event, fields),
  };
}

export function requestLogger({
  logger,
  createRequestId = () => randomUUID(),
  clock = () => performance.now(),
} = {}) {
  return (req, res, next) => {
    const requestId = createRequestId();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    const startedAt = clock();
    res.on('finish', () => {
      if (!logger) {
        return;
      }
      const rawUrl = req.originalUrl ?? req.url ?? '/';
      const path = rawUrl.split('?')[0];
      const durationMs = Number(Math.max(0, clock() - startedAt).toFixed(2));
      logger.info('http_request', {
        requestId,
        method: req.method,
        path,
        status: res.statusCode,
        durationMs,
      });
    });

    next();
  };
}
