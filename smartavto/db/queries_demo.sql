-- Примеры запросов для отчёта (JOIN + агрегация)
-- 1. Каталог с брендом и типом кузова
SELECT c.id, b.name AS brand, c.model, bt.name AS body_type, c.price
FROM cars c
INNER JOIN brands b ON b.id = c.brand_id
INNER JOIN body_types bt ON bt.id = c.body_type_id
ORDER BY c.price;

-- 2. Статистика по брендам (LEFT JOIN: бренды без авто тоже видны)
SELECT b.name AS brand, COUNT(c.id) AS cars_count, ROUND(AVG(c.price)) AS avg_price
FROM brands b
LEFT JOIN cars c ON c.brand_id = b.id
GROUP BY b.name
ORDER BY cars_count DESC;

-- 3. Заявки с автомобилем
SELECT r.id, r.name, r.type, r.status, b.name || ' ' || c.model AS car
FROM requests r
LEFT JOIN cars c ON c.id = r.car_id
LEFT JOIN brands b ON b.id = c.brand_id
ORDER BY r.created_at DESC;
