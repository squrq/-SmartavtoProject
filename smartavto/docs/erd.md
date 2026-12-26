# ER-диаграмма SmartAvto

Схема отражает актуальную структуру PostgreSQL. Таблица `users` содержит три роли (`user`, `operator`, `admin`); отдельные таблицы для ролей не нужны. Фото профиля хранится отдельно от пользовательских данных.

```mermaid
erDiagram
    BRANDS ||--o{ CARS : "марка"
    BODY_TYPES ||--o{ CARS : "тип кузова"
    CARS ||--o{ CAR_IMAGES : "фотографии"
    CARS ||--o{ CAR_SPECIFICATIONS : "характеристики"
    CARS o|--o{ REQUESTS : "интерес клиента"
    USERS o|--o{ REQUESTS : "создал"
    USERS o|--o{ REQUESTS : "назначенный оператор"
    REQUESTS ||--o{ REQUEST_MESSAGES : "переписка"
    USERS o|--o{ REQUEST_MESSAGES : "автор сообщения"
    USERS ||--o| USER_AVATARS : "фото профиля"

    BRANDS {
        int id PK
        string name UK
    }
    BODY_TYPES {
        int id PK
        string name UK
    }
    CARS {
        int id PK
        int brand_id FK
        int body_type_id FK
        string model
        int year
        decimal price
        string fuel
        string transmission
        string vehicle_condition
        int mileage
    }
    CAR_IMAGES {
        int id PK
        int car_id FK
        string url
        boolean is_main
    }
    CAR_SPECIFICATIONS {
        int id PK
        int car_id FK
        string name
        string value
    }
    USERS {
        int id PK
        string full_name
        string email UK
        string phone UK
        string password_hash
        string role
    }
    USER_AVATARS {
        int user_id PK, FK
        string content_type
        bytes content
        datetime updated_at
    }
    REQUESTS {
        int id PK
        int car_id FK
        int user_id FK
        int assigned_operator_id FK
        string type
        string status
        string message
    }
    REQUEST_MESSAGES {
        bigint id PK
        int request_id FK
        int sender_user_id FK
        string message
        datetime created_at
    }
```

Связи профиля и автора сообщения допускают `NULL`: заявку можно отправить без входа, а историю обращения сохраняют, если пользовательская запись удалена. Фотографии и характеристики удаляются вместе с автомобилем; сообщения — вместе с обращением.
