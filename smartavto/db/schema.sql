-- SmartAvto: схема БД (PostgreSQL), нормализована до 3НФ
DROP TABLE IF EXISTS requests, car_images, cars, users, body_types, brands CASCADE;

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
  mileage       INT NOT NULL DEFAULT 0 CHECK (mileage >= 0),
  color         VARCHAR(30),
  description   TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE car_images (
  id      SERIAL PRIMARY KEY,
  car_id  INT NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  url     VARCHAR(255) NOT NULL,
  is_main BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  full_name     VARCHAR(100) NOT NULL,
  email         VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  role          VARCHAR(10) NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE requests (
  id         SERIAL PRIMARY KEY,
  car_id     INT REFERENCES cars(id) ON DELETE SET NULL,
  user_id    INT REFERENCES users(id) ON DELETE SET NULL,
  name       VARCHAR(100) NOT NULL,
  phone      VARCHAR(25) NOT NULL,
  email      VARCHAR(120),
  type       VARCHAR(15) NOT NULL CHECK (type IN ('purchase','consultation')),
  message    TEXT,
  status     VARCHAR(15) NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','done','rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Индексы для фильтров каталога и админ-списка
CREATE INDEX idx_cars_brand    ON cars(brand_id);
CREATE INDEX idx_cars_body     ON cars(body_type_id);
CREATE INDEX idx_cars_price    ON cars(price);
CREATE INDEX idx_images_car    ON car_images(car_id);
CREATE INDEX idx_requests_stat ON requests(status);
