-- Replace demo-car SVG illustrations with local photographs without touching uploaded photos.
UPDATE car_images AS image
SET url = photo.url
FROM cars AS car
JOIN brands AS brand ON brand.id = car.brand_id
JOIN (VALUES
  ('Toyota', 'Camry', '/img/cars/vehicle-01.webp'),
  ('Toyota', 'Land Cruiser 300', '/img/cars/vehicle-02.webp'),
  ('BMW', '320i', '/img/cars/vehicle-03.webp'),
  ('Hyundai', 'Tucson', '/img/cars/vehicle-04.webp'),
  ('Kia', 'Rio', '/img/cars/vehicle-05.webp'),
  ('Tesla', 'Model 3', '/img/cars/vehicle-06.webp')
) AS photo(brand_name, model_name, url)
  ON photo.brand_name = brand.name AND photo.model_name = car.model
WHERE image.car_id = car.id AND image.is_main = TRUE AND right(image.url, 4) = '.svg';

INSERT INTO car_images (car_id, url, is_main)
SELECT car.id, photo.url, TRUE
FROM cars AS car
JOIN brands AS brand ON brand.id = car.brand_id
JOIN (VALUES
  ('Toyota', 'Camry', '/img/cars/vehicle-01.webp'),
  ('Toyota', 'Land Cruiser 300', '/img/cars/vehicle-02.webp'),
  ('BMW', '320i', '/img/cars/vehicle-03.webp'),
  ('Hyundai', 'Tucson', '/img/cars/vehicle-04.webp'),
  ('Kia', 'Rio', '/img/cars/vehicle-05.webp'),
  ('Tesla', 'Model 3', '/img/cars/vehicle-06.webp')
) AS photo(brand_name, model_name, url)
  ON photo.brand_name = brand.name AND photo.model_name = car.model
WHERE NOT EXISTS (
  SELECT 1 FROM car_images AS image WHERE image.car_id = car.id AND image.is_main = TRUE
);
