ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(15);
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('user','operator','admin'));
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone_unique ON users(phone);

ALTER TABLE cars ADD COLUMN IF NOT EXISTS trim VARCHAR(80);
ALTER TABLE cars ADD COLUMN IF NOT EXISTS vehicle_condition VARCHAR(10) NOT NULL DEFAULT 'used'
  CHECK (vehicle_condition IN ('new','used'));
ALTER TABLE cars ADD COLUMN IF NOT EXISTS drive_type VARCHAR(10)
  CHECK (drive_type IN ('fwd','rwd','awd','4wd'));
ALTER TABLE cars ADD COLUMN IF NOT EXISTS doors SMALLINT CHECK (doors BETWEEN 2 AND 6);
ALTER TABLE cars ADD COLUMN IF NOT EXISTS seats SMALLINT CHECK (seats BETWEEN 1 AND 12);
ALTER TABLE cars ADD COLUMN IF NOT EXISTS torque_nm INT CHECK (torque_nm > 0);
ALTER TABLE cars ADD COLUMN IF NOT EXISTS fuel_consumption NUMERIC(5,2) CHECK (fuel_consumption >= 0);
ALTER TABLE cars ADD COLUMN IF NOT EXISTS range_km INT CHECK (range_km >= 0);
ALTER TABLE cars ADD COLUMN IF NOT EXISTS acceleration_seconds NUMERIC(4,1) CHECK (acceleration_seconds > 0);
ALTER TABLE cars ADD COLUMN IF NOT EXISTS top_speed_kmh SMALLINT CHECK (top_speed_kmh > 0);
ALTER TABLE cars ADD COLUMN IF NOT EXISTS warranty_months SMALLINT CHECK (warranty_months >= 0);
ALTER TABLE car_images ALTER COLUMN url TYPE VARCHAR(1000);

CREATE TABLE IF NOT EXISTS car_specifications (
  id          SERIAL PRIMARY KEY,
  car_id      INT NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  name        VARCHAR(80) NOT NULL,
  value       VARCHAR(255) NOT NULL,
  sort_order  SMALLINT NOT NULL DEFAULT 0,
  UNIQUE (car_id, name)
);

CREATE INDEX IF NOT EXISTS idx_car_specs_car ON car_specifications(car_id, sort_order);
