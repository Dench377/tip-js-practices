-- Индивидуальный вариант № 7 (Сидорович Д. С., ЭФБО-17-25, № 23).
-- Задание: задачи, название которых содержит 'API' без учёта регистра, плюс категория.
SELECT t.id, t.title, t.completed, t.priority, t.category_id AS "categoryId", c.name AS category_name
FROM public.tasks t
JOIN public.categories c ON c.id = t.category_id
WHERE t.title ILIKE '%API%'
ORDER BY t.id;
