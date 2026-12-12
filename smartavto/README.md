# SmartAvto

Веб-сайт автосалона: каталог автомобилей, фильтры и поиск, заявки на покупку или консультацию, регистрация и вход.

**Команда:** Мирошниченко Виталий (капитан), Махамбет Ильяс, Ли Вадим, Шагалдиев Алим.

## Стек

HTML5, CSS3 (БЭМ, Mobile First, Flexbox, Grid), JavaScript ES6+, Node.js 22+, Express MVC, PostgreSQL, JWT, bcrypt, express-validator, CORS, Helmet. Для деплоя подготовлен Render Blueprint.

## Локальный запуск

Требуются Node.js 22 или новее и PostgreSQL.

```bash
npm ci
cp .env.example .env
npm run db:init
npm run dev
```

В `.env` задайте `DATABASE_URL` и замените `JWT_SECRET` на случайное значение не короче 32 символов. Приложение раздаёт сайт и API с одного адреса, поэтому локальный origin разрешается автоматически. Для внешнего фронтенда добавьте его точный origin в `CORS_ORIGINS`, разделяя несколько адресов запятыми.

`npm run db:init` удаляет и заново создаёт таблицы, а затем загружает демонстрационные данные. Используйте команду только для локальной базы, которую можно сбросить. Для существующей или облачной базы применяйте безопасные миграции:

```bash
npm run db:migrate
npm run db:seed   # только если база пустая; заполненные справочники не изменяются
```

Создайте администратора с собственным паролем:

```bash
npm run admin:create -- admin@smartavto.kz "ВАШ_СИЛЬНЫЙ_ПАРОЛЬ" "Администратор"
```

Проверки перед запуском:

```bash
npm run build
npm test
```

## Деплой в Render

Файл `render.yaml` находится в корне репозитория и описывает Node.js-сервис и PostgreSQL в регионе Frankfurt. В Render выберите **New → Blueprint** для репозитория: сервис мигрирует схему при запуске, проверяет готовность через `/api/ready`, а демо-данные загружаются только при первом деплое. Render автоматически создаст случайный `JWT_SECRET`.

План `free` в Blueprint подходит для учебного демонстрационного запуска. Перед реальным использованием проверьте актуальные ограничения бесплатных инстансов Render и срок хранения бесплатной PostgreSQL-базы.

## Структура

```text
db/              schema.sql, migrations/, seed.sql, queries_demo.sql
src/             config, routes, controllers, models, middleware, utils (MVC)
public/          HTML, CSS, клиентские ES-модули
scripts/         проверка сборки, миграции, начальные данные, создание администратора
test/            интеграционные проверки HTTP API
```

## REST API

| Метод | URL | Доступ | Описание |
|---|---|---|---|
| GET | `/api/health` | все | Проверка доступности сервера |
| GET | `/api/ready` | все | Проверка доступности сервера и PostgreSQL |
| GET | `/api/cars` | все | Каталог; фильтры `brand`, `body`, `minPrice`, `maxPrice`, `q`, `sort` |
| GET | `/api/cars/:id` | все | Автомобиль и фотографии |
| POST / PUT / DELETE | `/api/cars[/:id]` | admin | CRUD автомобилей |
| GET | `/api/brands`, `/api/body-types`, `/api/stats` | все | Справочники и статистика |
| POST | `/api/requests` | все | Заявка на покупку или консультацию |
| GET | `/api/requests?status=new` | admin | Список заявок с необязательным фильтром |
| PATCH | `/api/requests/:id/status` | admin | Смена статуса заявки |
| POST | `/api/auth/register`, `/api/auth/login` | все | Регистрация и вход, ответ содержит JWT |
| GET | `/api/auth/me` | user | Текущий пользователь |

Ошибки API возвращают JSON с `message` и стабильным `code`; ошибки валидации дополнительно содержат список `errors`. SQL-запросы используют параметры PostgreSQL `$1`, `$2` и т.д.

## Ответственность в команде

| Участник | Зона |
|---|---|
| Мирошниченко Виталий, капитан | Express/MVC, REST API, серверная валидация, CORS, сборка и деплой |
| Махамбет Ильяс | Вёрстка: БЭМ, Mobile First, Flexbox/Grid, адаптивность (`public/`, `public/css/`) |
| Ли Вадим | Клиентский JavaScript: каталог, фильтры, Fetch API, индикаторы, ошибки и валидация форм (`public/js/`) |
| Шагалдиев Алим | Схема PostgreSQL и ER-диаграмма, регистрация и вход (bcrypt, JWT) |

## Работа с Git

- В `main` напрямую не пушим. Для этой серверной части используйте ветку `feature/backend`; для остальных частей предусмотрены `feature/markup`, `feature/frontend-js` и `feature/database`.
- Используйте осмысленные сообщения коммитов, например `feat: add safe database migrations`.
- Изменения вливаются через Pull Request.
- `.env` и секреты не коммитим.
