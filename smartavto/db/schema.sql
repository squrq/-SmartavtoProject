-- SmartAvto: схема БД (PostgreSQL), нормализована до 3НФ
DROP TABLE IF EXISTS request_messages, requests, car_images, car_specifications, cars, users, body_types, brands CASCADE;

CREATE TABLE brands (
  id   SERIAL PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE body_types (
  id   SERIAL PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE cars (
  id            SERIAL PRIMARY KEY,
  brand_id      INT NOT NULL REFERENCES brands(id) ON DELETE RESTRICT,
  body_type_id  INT NOT NULL REFERENCES body_types(id) ON DELETE RESTRICT,
  model         VARCHAR(80) NOT NULL,
  year          SMALLINT NOT NULL CHECK (year BETWEEN 1990 AND 2100),
  price         NUMERIC(12,2) NOT NULL CHECK (price > 0),
  engine_volume NUMERIC(3,1),
  horsepower    SMALLINT,
  fuel          VARCHAR(20) NOT NULL CHECK (fuel IN ('petrol','diesel','hybrid','electric')),
  transmission  VARCHAR(20) NOT NULL CHECK (transmission IN ('manual','automatic')),
  trim          VARCHAR(80),
  vehicle_condition VARCHAR(10) NOT NULL DEFAULT 'used' CHECK (vehicle_condition IN ('new','used')),
  drive_type    VARCHAR(10) CHECK (drive_type IN ('fwd','rwd','awd','4wd')),
  doors         SMALLINT CHECK (doors BETWEEN 2 AND 6),
  seats         SMALLINT CHECK (seats BETWEEN 1 AND 12),
  torque_nm     INT CHECK (torque_nm > 0),
  fuel_consumption NUMERIC(5,2) CHECK (fuel_consumption >= 0),
  range_km      INT CHECK (range_km >= 0),
  acceleration_seconds NUMERIC(4,1) CHECK (acceleration_seconds > 0),
  top_speed_kmh SMALLINT CHECK (top_speed_kmh > 0),
  warranty_months SMALLINT CHECK (warranty_months >= 0),
  mileage       INT NOT NULL DEFAULT 0 CHECK (mileage >= 0),
  color         VARCHAR(30),
  description   TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE car_images (
  id      SERIAL PRIMARY KEY,
  car_id  INT NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  url     VARCHAR(1000) NOT NULL,
  is_main BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE car_specifications (
  id          SERIAL PRIMARY KEY,
  car_id      INT NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  name        VARCHAR(80) NOT NULL,
  value       VARCHAR(255) NOT NULL,
  sort_order  SMALLINT NOT NULL DEFAULT 0,
  UNIQUE (car_id, name)
);

CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  full_name     VARCHAR(100) NOT NULL,
  email         VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  phone         VARCHAR(15) UNIQUE,
  role          VARCHAR(10) NOT NULL DEFAULT 'user' CHECK (role IN ('user','operator','admin')),
  is_blocked    BOOLEAN NOT NULL DEFAULT FALSE,
  blocked_at    TIMESTAMPTZ,
  blocked_by    INT REFERENCES users(id) ON DELETE SET NULL,
  block_reason  VARCHAR(255),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_avatars (
  user_id      INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  content      BYTEA NOT NULL CHECK (octet_length(content) <= 5242880),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE requests (
  id         SERIAL PRIMARY KEY,
  car_id     INT REFERENCES cars(id) ON DELETE SET NULL,
  user_id    INT REFERENCES users(id) ON DELETE SET NULL,
  name       VARCHAR(100) NOT NULL,
  phone      VARCHAR(25) NOT NULL,
  email      VARCHAR(120),
  type       VARCHAR(15) NOT NULL CHECK (type IN ('purchase','consultation','support')),
  message    TEXT,
  assigned_operator_id INT REFERENCES users(id) ON DELETE SET NULL,
  status     VARCHAR(15) NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','done','rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE request_messages (
  id              BIGSERIAL PRIMARY KEY,
  request_id      INT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  sender_user_id  INT REFERENCES users(id) ON DELETE SET NULL,
  message         VARCHAR(2000) NOT NULL CHECK (length(trim(message)) BETWEEN 1 AND 2000),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at         TIMESTAMPTZ
);

-- Индексы для фильтров каталога и админ-списка
CREATE INDEX idx_cars_brand    ON cars(brand_id);
CREATE INDEX idx_cars_body     ON cars(body_type_id);
CREATE INDEX idx_cars_price    ON cars(price);
CREATE INDEX idx_images_car    ON car_images(car_id);
CREATE INDEX idx_car_specs_car ON car_specifications(car_id, sort_order);
CREATE INDEX idx_requests_stat ON requests(status);
CREATE INDEX idx_requests_user_created ON requests(user_id, created_at DESC);
CREATE INDEX idx_requests_operator_status ON requests(assigned_operator_id, status);
CREATE INDEX idx_request_messages_thread ON request_messages(request_id, created_at, id);
