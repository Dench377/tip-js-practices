import { createPool } from '../src/db.js';
import { buildListTasksQuery } from '../src/query-builders.js';

const connectionString = process.env.DATABASE_URL?.trim();
if (!connectionString) {
  throw new Error('Не задан DATABASE_URL.');
}

const query = buildListTasksQuery({ completed: false });
console.log('SQL:', query);

const pool = createPool(connectionString);
try {
  const result = await pool.query(query);
  console.table(result.rows);
} finally {
  await pool.end();
}
