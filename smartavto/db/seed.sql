-- Демонстрационные данные каталога для проекта и локального запуска.
INSERT INTO brands (name) VALUES ('Toyota'),('BMW'),('Hyundai'),('Kia'),('Tesla');
INSERT INTO body_types (name) VALUES ('Седан'),('Кроссовер'),('Хэтчбек'),('Внедорожник');

INSERT INTO cars (brand_id, body_type_id, model, year, price, engine_volume, horsepower,
                  fuel, transmission, mileage, color, description, trim, vehicle_condition,
                  drive_type, doors, seats, torque_nm, fuel_consumption, range_km,
                  acceleration_seconds, top_speed_kmh, warranty_months) VALUES
 (1,1,'Camry',2023,16500000,2.5,200,'petrol','automatic',0,'Белый','Комфортный седан бизнес-класса с просторным салоном и современными системами безопасности.',
  '2.5 Prestige','new','fwd',4,5,243,7.8,NULL,8.7,210,36),
 (1,4,'Land Cruiser 300',2024,48000000,3.3,309,'diesel','automatic',0,'Чёрный','Полноразмерный внедорожник с дизельным двигателем и полным приводом для дальних поездок.',
  '3.3D Premium','new','4wd',5,7,700,8.9,NULL,6.9,210,36),
 (2,1,'320i',2022,22000000,2.0,184,'petrol','automatic',15000,'Серый','Седан с задним приводом, спортивной настройкой шасси и комплектацией M Sport.',
  'M Sport','used','rwd',4,5,300,6.5,NULL,7.4,235,12),
 (3,2,'Tucson',2024,14500000,2.0,156,'petrol','automatic',0,'Синий','Практичный семейный кроссовер с полным приводом, камерой заднего вида и просторным багажником.',
  '2.0 Comfort','new','awd',5,5,192,8.1,NULL,10.4,191,36),
 (4,3,'Rio',2023,8900000,1.6,123,'petrol','automatic',0,'Красный','Компактный городской автомобиль с автоматической коробкой и доступным обслуживанием.',
  '1.6 Luxe','used','fwd',5,5,151,6.6,NULL,11.2,190,12),
 (5,1,'Model 3',2023,24000000,NULL,283,'electric','automatic',8000,'Белый','Электрический седан с полным приводом, быстрым разгоном и запасом хода до 533 км.',
  'Long Range','used','awd',4,5,493,NULL,533,4.4,233,12);

INSERT INTO car_specifications (car_id, name, value, sort_order) VALUES
 (1,'Клиренс','155 мм',1),(1,'Объём багажника','524 л',2),(1,'Подогрев сидений','Передние и задние',3),
 (2,'Клиренс','230 мм',1),(2,'Объём багажника','621 л',2),(2,'Блокировка дифференциала','Есть',3),
 (3,'Клиренс','135 мм',1),(3,'Объём багажника','480 л',2),(3,'Пакет','M Sport',3),
 (4,'Клиренс','181 мм',1),(4,'Объём багажника','539 л',2),(4,'Камера','Заднего вида',3),
 (5,'Клиренс','160 мм',1),(5,'Объём багажника','325 л',2),(5,'Мультимедиа','Apple CarPlay',3),
 (6,'Запас хода','533 км',1),(6,'Объём багажника','594 л',2),(6,'Зарядка DC','До 250 кВт',3);

INSERT INTO car_images (car_id, url, is_main) VALUES
 (1,'/img/cars/vehicle-01.webp',TRUE),(2,'/img/cars/vehicle-02.webp',TRUE),(3,'/img/cars/vehicle-03.webp',TRUE),
 (4,'/img/cars/vehicle-04.webp',TRUE),(5,'/img/cars/vehicle-05.webp',TRUE),(6,'/img/cars/vehicle-06.webp',TRUE);
