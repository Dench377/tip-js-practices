import { createPool } from '../src/db.js';
import { buildListTasksQuery } from '../src/query-builders.js';

const connectionString = process.env.DATABASE_URL?.trim();
if (!connectionString) {
  throw new Error('Не задан DATABASE_URL.');
}

// 1. Генерация SQL-запроса и параметров для фильтра { completed: false }
const query = buildListTasksQuery({ completed: false });
console.log('Сгенерированный SQL-запрос:', query);

// 2. Подключение к БД из задания 2 (tip_tasks) и выполнение запроса
const pool = createPool(connectionString);
try {
  const result = await pool.query(query);
  console.log(`\nРезультаты выборки (строк: ${result.rows.length}):`);
  console.table(result.rows);
} finally {
  await pool.end();
}
