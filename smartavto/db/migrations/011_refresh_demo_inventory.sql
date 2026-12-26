-- Keep the demonstration catalog balanced between new and used inventory.
-- New examples have zero mileage so the condition and odometer agree.
UPDATE cars AS car
SET vehicle_condition = 'new',
    mileage = 0
FROM brands AS brand,
     (VALUES
       ('BMW', '320i'),
       ('Kia', 'Rio'),
       ('Tesla', 'Model 3'),
       ('Toyota', 'Corolla'),
       ('BMW', 'X5'),
       ('BMW', 'i4'),
       ('Hyundai', 'Elantra'),
       ('Hyundai', 'Santa Fe'),
       ('Kia', 'Sportage'),
       ('Kia', 'K5'),
       ('Tesla', 'Model Y'),
       ('Toyota', 'RAV4')
     ) AS demo(brand_name, model_name)
WHERE car.brand_id = brand.id
  AND brand.name = demo.brand_name
  AND car.model = demo.model_name;
