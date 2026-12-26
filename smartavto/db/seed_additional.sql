INSERT INTO brands (name) VALUES ('Toyota'),('BMW'),('Hyundai'),('Kia'),('Tesla')
ON CONFLICT (name) DO NOTHING;
INSERT INTO body_types (name) VALUES ('Седан'),('Кроссовер'),('Хэтчбек'),('Внедорожник')
ON CONFLICT (name) DO NOTHING;

INSERT INTO cars (brand_id, body_type_id, model, year, price, engine_volume, horsepower, fuel, transmission, mileage, color, description)
SELECT b.id, bt.id, v.model, v.year, v.price, v.engine_volume, v.horsepower, v.fuel,
       v.transmission, v.mileage, v.color, v.description
FROM (VALUES
  ('Toyota','Кроссовер','RAV4',2023,18700000,2.5,199,'petrol','automatic',18000,'Серебристый','Практичный кроссовер для города и поездок.'),
  ('Toyota','Седан','Corolla',2024,12900000,1.8,140,'petrol','automatic',0,'Белый','Компактный седан для ежедневных поездок.'),
  ('BMW','Кроссовер','X5',2023,36500000,3.0,340,'petrol','automatic',23500,'Чёрный','Просторный кроссовер с полным приводом.'),
  ('BMW','Седан','i4',2024,31500000,NULL,340,'electric','automatic',5000,'Синий','Электрический седан для динамичных поездок.'),
  ('Hyundai','Седан','Elantra',2024,12500000,2.0,149,'petrol','automatic',7500,'Серый','Современный седан с удобным салоном.'),
  ('Hyundai','Кроссовер','Santa Fe',2023,21500000,2.5,194,'petrol','automatic',18000,'Зелёный','Семейный кроссовер с просторным салоном.'),
  ('Kia','Кроссовер','Sportage',2024,16800000,2.0,150,'petrol','automatic',0,'Белый','Универсальный кроссовер для поездок каждый день.'),
  ('Kia','Седан','K5',2023,15100000,2.0,150,'petrol','automatic',12000,'Графитовый','Комфортный седан с выразительным дизайном.'),
  ('Tesla','Кроссовер','Model Y',2024,32900000,NULL,384,'electric','automatic',4500,'Белый','Электрический кроссовер с просторным багажником.')
) AS v(brand, body_type, model, year, price, engine_volume, horsepower, fuel, transmission, mileage, color, description)
JOIN brands b ON b.name = v.brand
JOIN body_types bt ON bt.name = v.body_type
WHERE NOT EXISTS (
  SELECT 1 FROM cars existing WHERE existing.brand_id = b.id AND existing.model = v.model
);

INSERT INTO car_images (car_id, url, is_main)
SELECT c.id, v.url, TRUE
FROM (VALUES
  ('Toyota','RAV4','/img/cars/rav4.svg'),
  ('Toyota','Corolla','/img/cars/corolla.svg'),
  ('BMW','X5','/img/cars/bmwx5.svg'),
  ('BMW','i4','/img/cars/bmwi4.svg'),
  ('Hyundai','Elantra','/img/cars/elantra.svg'),
  ('Hyundai','Santa Fe','/img/cars/santafe.svg'),
  ('Kia','Sportage','/img/cars/sportage.svg'),
  ('Kia','K5','/img/cars/k5.svg'),
  ('Tesla','Model Y','/img/cars/modely.svg')
) AS v(brand, model, url)
JOIN brands b ON b.name = v.brand
JOIN cars c ON c.brand_id = b.id AND c.model = v.model
WHERE NOT EXISTS (SELECT 1 FROM car_images i WHERE i.car_id = c.id);
