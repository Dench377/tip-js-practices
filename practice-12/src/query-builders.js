export const taskColumns = `
  id,
  title,
  completed,
  priority,
  category_id AS "categoryId"`;

// Экранирование спецсимволов LIKE/ILIKE для буквального поиска подстроки
export function escapeLikePattern(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

export function buildListTasksQuery(filters = {}) {
  const conditions = [];
  const values = [];

  if (typeof filters?.completed === 'boolean') {
    values.push(filters.completed);
    conditions.push(`completed = $${values.length}`);
  }

  if (typeof filters?.priority === 'string' && filters.priority.length > 0) {
    values.push(filters.priority);
    conditions.push(`priority = $${values.length}`);
  }

  if (filters?.categoryId !== null && filters?.categoryId !== undefined) {
    values.push(filters.categoryId);
    conditions.push(`category_id = $${values.length}`);
  }

  if (typeof filters?.q === 'string' && filters.q.length > 0) {
    values.push(`%${escapeLikePattern(filters.q)}%`);
    conditions.push(`title ILIKE $${values.length} ESCAPE '\\'`);
  }

  const whereClause = conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';
  return {
    text: `SELECT ${taskColumns} FROM public.tasks${whereClause} ORDER BY id`,
    values,
  };
}

const UPDATE_FIELD_MAP = [
  ['title', 'title'],
  ['completed', 'completed'],
  ['priority', 'priority'],
  ['categoryId', 'category_id'],
];
const ALLOWED_UPDATE_KEYS = new Set(UPDATE_FIELD_MAP.map(([key]) => key));

export function buildUpdateTaskQuery(id, changes) {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) {
    throw new TypeError('Объект изменений должен быть непустым.');
  }

  for (const key of Object.keys(changes)) {
    if (!ALLOWED_UPDATE_KEYS.has(key)) {
      throw new Error(`Неизвестное поле для изменения: ${key}.`);
    }
  }

  const assignments = [];
  const values = [];

  for (const [jsonKey, columnName] of UPDATE_FIELD_MAP) {
    if (Object.hasOwn(changes, jsonKey)) {
      values.push(changes[jsonKey]);
      assignments.push(`${columnName} = $${values.length}`);
    }
  }

  if (assignments.length === 0) {
    throw new Error('Не переданы поля для изменения.');
  }

  values.push(id);
  return {
    text: `UPDATE public.tasks SET ${assignments.join(', ')} WHERE id = $${values.length} RETURNING ${taskColumns}`,
    values,
  };
}
