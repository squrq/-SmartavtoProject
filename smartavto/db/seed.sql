-- Тестовые данные. Фото-пути — заглушки, замените реальными файлами в public/img/cars/
INSERT INTO brands (name) VALUES ('Toyota'),('BMW'),('Hyundai'),('Kia'),('Tesla');
INSERT INTO body_types (name) VALUES ('Седан'),('Кроссовер'),('Хэтчбек'),('Внедорожник');

INSERT INTO cars (brand_id, body_type_id, model, year, price, engine_volume, horsepower, fuel, transmission, mileage, color, description) VALUES
 (1,1,'Camry',2023,16500000,2.5,200,'petrol','automatic',0,'Белый','Флагманский седан бизнес-класса.'),
 (1,4,'Land Cruiser 300',2024,48000000,3.3,309,'diesel','automatic',0,'Чёрный','Рамный внедорожник для любых дорог.'),
 (2,1,'320i',2022,22000000,2.0,184,'petrol','automatic',15000,'Серый','Спортивный седан с отличной динамикой.'),
 (3,2,'Tucson',2024,14500000,2.0,156,'petrol','automatic',0,'Синий','Семейный кроссовер.'),
 (4,3,'Rio',2023,8900000,1.6,123,'petrol','automatic',0,'Красный','Экономичный городской хэтчбек.'),
 (5,1,'Model 3',2023,24000000,NULL,283,'electric','automatic',8000,'Белый','Электроседан с запасом хода до 500 км.');

INSERT INTO car_images (car_id, url, is_main) VALUES
 (1,'/img/cars/camry.jpg',TRUE),(2,'/img/cars/lc300.jpg',TRUE),(3,'/img/cars/bmw320.jpg',TRUE),
 (4,'/img/cars/tucson.jpg',TRUE),(5,'/img/cars/rio.jpg',TRUE),(6,'/img/cars/model3.jpg',TRUE);
