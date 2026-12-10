# SmartAvto

Веб-сайт автосалона: каталог автомобилей (модели, характеристики, фото, цены), фильтры и поиск, заявки на покупку или консультацию, вход и регистрация.

**Команда:** Мирошниченко Виталий (капитан), Махамбет Ильяс, Ли Вадим, Шагалдиев Алим.

## Стек
HTML5 (БЭМ, Mobile First), CSS3 (Flexbox, Grid), JavaScript ES6+ (fetch, async/await) · Node.js, Express (MVC) · PostgreSQL · JWT, bcrypt, express-validator, CORS, helmet · деплой: Render.

## Запуск
```bash
npm install
cp .env.example .env      # заполнить DATABASE_URL и JWT_SECRET
npm run db:init           # создаст таблицы и тестовые данные
npm run admin:create -- admin@smartavto.kz Passw0rd123 "Администратор"
npm run dev               # http://localhost:3000
```

## Структура
```
db/          schema.sql, seed.sql, queries_demo.sql
src/         config, routes, controllers, models, middleware, utils  (MVC)
public/      фронтенд: html, css (БЭМ), js (ES-модули)
scripts/     initDb.js, createAdmin.js
docs/        отчёт, ER-диаграмма, скриншоты
```

## REST API
| Метод | URL | Доступ | Описание |
|---|---|---|---|
| GET | /api/cars | все | Каталог; фильтры `brand, body, minPrice, maxPrice, q, sort` |
| GET | /api/cars/:id | все | Карточка авто с фото |
| POST / PUT / DELETE | /api/cars[/:id] | admin | CRUD автомобилей |
| GET | /api/brands, /api/body-types | все | Справочники |
| GET | /api/stats | все | Агрегация по брендам |
| POST | /api/requests | все | Заявка на покупку/консультацию |
| GET | /api/requests | admin | Список заявок |
| PATCH | /api/requests/:id/status | admin | Смена статуса |
| POST | /api/auth/register, /login | все | Регистрация, вход (JWT) |
| GET | /api/auth/me | user | Текущий пользователь |

## Кто за что отвечает
| Участник | Зона |
|---|---|
| Мирошниченко Виталий | Express/MVC, REST API, валидация, CORS, деплой, сборка |
| Махамбет Ильяс | Вёрстка: БЭМ, Mobile First, Flexbox/Grid, адаптивность (`public/*.html`, `public/css/`) |
| Ли Вадим | Frontend JS: каталог, фильтры, fetch, индикаторы и ошибки, валидация форм (`public/js/`) |
| Шагалдиев Алим | БД (`db/`, ER-диаграмма), регистрация и вход (bcrypt, JWT) |

## Правила работы с Git
- В `main` напрямую не пушим. Ветки: `feature/markup`, `feature/frontend-js`, `feature/database`, `feature/backend`.
- Коммиты от своего аккаунта, осмысленные: `feat: фильтр каталога по цене`.
- Слияние через Pull Request, проверяет капитан.
- `.env` не коммитим никогда.
