import { createPool } from '../src/db.js';

const connectionString = process.env.DATABASE_URL?.trim();
if (!connectionString) {
  throw new Error('Не задан DATABASE_URL.');
}

const pool = createPool(connectionString);
const client = await pool.connect();

try {
  const before = await client.query('SELECT count(*)::int AS total FROM public.tasks');
  console.log('До транзакции (задач):', before.rows[0].total);

  await client.query('BEGIN');
  console.log('BEGIN');

  const inserted = await client.query(
    "INSERT INTO public.tasks (title, priority, category_id) VALUES ('Временная задача 1', 'high', 2) RETURNING id",
  );
  console.log('Шаг 1 выполнен (INSERT id=' + inserted.rows[0].id + ')');

  // Шаг 2: намеренно нарушаем FK (category_id = 999)
  console.log('Шаг 2: INSERT с несуществующей категорией category_id=999...');
  await client.query(
    "INSERT INTO public.tasks (title, priority, category_id) VALUES ('Ошибочная задача 2', 'low', 999)",
  );

  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK');
  console.log(`Ошибка (${error.code}): ${error.message}`);
  console.log('Выполнен ROLLBACK — обе операции отменены.');
} finally {
  const after = await client.query('SELECT count(*)::int AS total FROM public.tasks');
  console.log('После отката (задач):', after.rows[0].total);
  client.release();
  await pool.end();
}
