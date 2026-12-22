# Бэкенд: проектное решение

> Статус: **проект, а не реализация**. В сдаче работает статический фронтенд:
> ответы API лежат JSON-файлами в `public/api/v1/orders/`, счёт — готовый PDF.
> Этот документ показывает, как контракт `src/api/contract.ts` и сценарий
> покупателя ложатся на PostgreSQL и HTTP API. Ничего из описанного ниже не
> выдаётся за работающий сервер; границы прототипа перечислены в конце.

Документ нужен, потому что контракт v1 уже отделяет провод от домена:
состояние приходит машинным ключом, деньги — целыми копейками с валютой,
позиция — размеченное объединение, счёт может отсутствовать. Серверная схема
ниже сохраняет эти инварианты, а не пересказывает JSON из `materials/`.

## 1. Стек и границы

| Слой         | Выбор                       | Почему                                                                                      |
| ------------ | --------------------------- | ------------------------------------------------------------------------------------------- |
| Runtime      | Node.js 22 + TypeScript 5.9 | Тот же язык и те же типы, что у клиента; контракт можно держать в общей библиотеке          |
| HTTP         | Fastify 5                   | Схемы запросов/ответов, request-id, pino-логи, хуки авторизации без самодельного фреймворка |
| БД           | PostgreSQL 16               | Транзакции, частичные уникальные индексы, `jsonb`, RLS, WAL/PITR                            |
| SQL          | Kysely + SQL-миграции       | SQL остаётся видимым: частичные индексы и блокировки не прячутся за ORM                     |
| Валидация    | zod                         | Та же схема, что у клиента, проверяет вход и ответ; из неё генерируется OpenAPI             |
| Файлы счетов | S3-совместимое хранилище    | PDF не лежит в публичном каталоге; версия и sha256 фиксируются в БД                         |
| Прокси       | Caddy или nginx             | TLS, HSTS, лимиты; приложение слушает HTTP только на localhost                              |

Отклонённые варианты:

- **Prisma** — удобна для CRUD, но частичный уникальный индекс «один
  выставленный счёт на заявку» и RLS придётся обходить ручным SQL; для этого
  домена SQL-миграции честнее.
- **Отдельный сервис на Go** — второй язык ради одного экрана; выигрыша нет,
  а общий контракт с фронтендом теряется.
- **Считать итог только на клиенте** — удобно для демо, но сумму счёта нельзя
  доверять браузеру. Сервер считает из строк и возвращает `totals` для сверки;
  клиент тоже пересчитывает и сообщает о расхождении.

## 2. Инварианты домена

Их проще проверить в одном месте, чем ловить в компонентах:

1. **Обработка и оплата — разные оси.** `orders.status` описывает этап
   обработки, `orders.payment_status` — факт денег. «Счёт готов» не означает
   «оплачен».
2. **Позиция — состояние, а не набор nullable-полей.** `matched` имеет
   выбранное предложение; `sourcing` — не имеет; `substitution` имеет
   предложение, но ждёт решения; `excluded` имеет причину. Цену у
   `sourcing`/`excluded` прочитать нельзя.
3. **Счёт — документ финального состава.** Пока есть `sourcing` или
   `substitution`, счёта нет (`invoice = null`), а не «пустой счёт». Счёт
   появляется только когда состав зафиксирован.
4. **Выставленный счёт неизменяем.** Перевыставление создаёт новую версию с
   новым номером; прежняя остаётся в истории. PDF и его sha256 привязаны к
   версии.
5. **Итог — производная от позиций.** `totals.matchedAmount` считается по
   `matched`-строкам; денормализованное значение в БД допустимо только как
   кэш с проверкой, а не как источник истины.
6. **Доступ — по владельцу.** Покупатель видит только свои заявки; чужая
   заявка отвечает `404`, чтобы не подтверждать её существование.
7. **Аудит — только добавление.** Кто, что, когда и с каким `request-id`
   изменил; записи аудита нельзя править или удалять приложением.

## 3. ER-модель

```mermaid
erDiagram
    users ||--o{ orders : "владеет"
    users ||--o{ audit_events : "действует"
    orders ||--o{ order_items : "содержит"
    orders ||--o{ invoices : "выставляет"
    orders ||--o{ audit_events : "имеет"
    order_items ||--o{ supplier_offers : "предложения"
    order_items ||--o{ substitution_decisions : "решение"
    suppliers ||--o{ supplier_offers : "предлагает"
    invoices ||--o{ invoice_lines : "фиксирует"
    invoices ||--o| invoices : "заменяет"
    idempotency_keys ||--o{ substitution_decisions : "защищает"
```

`users` — и покупатели, и менеджеры: роль лежит в пользователе, а не в
отдельной таблице, потому что модель прав одна. `orders.user_id` — владелец
заявки; реквизиты плательщика на момент выставления счёта дублируются в
`invoice_lines`/`invoices` (снимок), чтобы смена карточки компании не меняла
уже выставленный документ.

## 4. DDL PostgreSQL

Ниже — минимальный, но целостный каркас. `app_role` — роль приложения;
миграции выполняет отдельная `migrator_role`, у неё нет доступа к рантайму.

```sql
create extension if not exists pgcrypto;
create extension if not exists citext;

create type user_role as enum ('customer', 'manager', 'admin');
create type order_status as enum (
  'received', 'sourcing', 'awaiting_approval',
  'proposal_ready', 'paid_preparing', 'shipped', 'cancelled'
);
create type payment_status as enum ('unpaid', 'paid');
create type item_state as enum ('matched', 'sourcing', 'substitution', 'excluded');
create type invoice_status as enum ('issued', 'superseded', 'void');
create type substitution_decision as enum ('approve', 'decline');

create table users (
  id            uuid primary key default gen_random_uuid(),
  email         citext not null unique,
  -- null, если вход только через OIDC; иначе argon2id, не bcrypt.
  password_hash text,
  display_name  text not null,
  role          user_role not null default 'customer',
  company_name  text,
  inn           text check (inn ~ '^([0-9]{10}|[0-9]{12})$'),
  kpp           text check (kpp ~ '^[0-9]{9}$'),
  address       text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table orders (
  id            uuid primary key default gen_random_uuid(),
  number        text not null unique check (number ~ '^[0-9]{6,12}$'),
  user_id       uuid not null references users(id) on delete restrict,
  status        order_status not null default 'received',
  payment_status payment_status not null default 'unpaid',
  -- Причина действия: substitution_approval | payment_required | ...
  reason_code   text,
  reason_item_ids bigint[] not null default '{}',
  -- Оптимистическая блокировка для решений покупателя.
  version       integer not null default 1 check (version > 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint orders_action_reason check (
    status <> 'awaiting_approval' or reason_code is not null
  )
);

create table order_items (
  id                bigint generated by default as identity primary key,
  order_id          uuid not null references orders(id) on delete cascade,
  position          smallint not null check (position > 0),
  requested_name    text not null check (length(btrim(requested_name)) > 0),
  quantity          numeric(12, 3) not null check (quantity > 0),
  unit              text not null check (length(btrim(unit)) > 0),
  state             item_state not null default 'sourcing',
  selected_offer_id uuid,
  reason_code       text,
  unique (order_id, position),
  constraint order_items_selected_only_when_matched check (
    (state = 'matched' and selected_offer_id is not null)
    or (state <> 'matched' and selected_offer_id is null)
  )
);

create table suppliers (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  inn        text check (inn ~ '^([0-9]{10}|[0-9]{12})$'),
  created_at timestamptz not null default now()
);

create table supplier_offers (
  id                 uuid primary key default gen_random_uuid(),
  order_item_id      bigint not null references order_items(id) on delete cascade,
  supplier_id        uuid not null references suppliers(id) on delete restrict,
  sku                text not null,
  unit_price_kopecks bigint not null check (unit_price_kopecks >= 0),
  eta_min_days       smallint not null check (eta_min_days >= 0),
  eta_max_days       smallint not null check (eta_max_days >= eta_min_days),
  created_at         timestamptz not null default now(),
  unique (order_item_id, supplier_id, sku),
  -- Нужен для составного FK ниже: выбранное предложение обязано
  -- принадлежать той же позиции, а не просто существовать.
  unique (id, order_item_id)
);

alter table order_items
  add constraint order_items_selected_offer_fk
  foreign key (selected_offer_id, id)
  references supplier_offers(id, order_item_id);

create table invoices (
  id                  uuid primary key default gen_random_uuid(),
  order_id            uuid not null references orders(id) on delete restrict,
  version             integer not null check (version > 0),
  number              text not null unique,
  status              invoice_status not null default 'issued',
  total_kopecks       bigint not null check (total_kopecks >= 0),
  pdf_object_key      text not null,
  pdf_sha256          char(64) not null check (pdf_sha256 ~ '^[0-9a-f]{64}$'),
  supersedes_invoice_id uuid references invoices(id) on delete restrict,
  issued_at           timestamptz not null default now(),
  superseded_at       timestamptz,
  unique (order_id, version),
  constraint invoices_superseded_consistency check (
    (status = 'superseded') = (superseded_at is not null)
  )
);

-- В любой момент у заявки не больше одного действующего счёта.
create unique index invoices_one_issued
  on invoices (order_id)
  where status = 'issued';

create table invoice_lines (
  id                 bigserial primary key,
  invoice_id         uuid not null references invoices(id) on delete cascade,
  order_item_id      bigint not null references order_items(id) on delete restrict,
  position           smallint not null check (position > 0),
  description        text not null,
  quantity           numeric(12, 3) not null check (quantity > 0),
  unit               text not null,
  unit_price_kopecks bigint not null check (unit_price_kopecks >= 0),
  line_total_kopecks bigint not null check (line_total_kopecks >= 0),
  unique (invoice_id, position)
);

create table idempotency_keys (
  key           text primary key,
  user_id       uuid not null references users(id) on delete cascade,
  method        text not null,
  path          text not null,
  request_hash  char(64) not null,
  status_code   smallint not null,
  response_body jsonb not null,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null
);

create table substitution_decisions (
  id              uuid primary key default gen_random_uuid(),
  order_item_id   bigint not null references order_items(id) on delete restrict,
  offer_id        uuid not null references supplier_offers(id) on delete restrict,
  actor_user_id   uuid not null references users(id) on delete restrict,
  decision        substitution_decision not null,
  idempotency_key text not null references idempotency_keys(key) on delete restrict,
  created_at      timestamptz not null default now(),
  unique (offer_id)
);

create table audit_events (
  id            bigserial primary key,
  occurred_at   timestamptz not null default now(),
  actor_user_id uuid references users(id) on delete set null,
  actor_role    user_role,
  action        text not null,
  entity_type   text not null,
  entity_id     text,
  request_id    text,
  ip            inet,
  diff          jsonb not null default '{}'
);

-- Аудит дописывается только через insert; правки и удаления запрещены роли.
revoke update, delete on audit_events from app_role;
grant insert, select on audit_events to app_role;
```

Этот DDL прогнан на чистой базе PostgreSQL 16 (`postgres:16-alpine`):
созданы 10 таблиц, вставка заявки/позиции/предложения/счёта/строк/решения и
аудита проходит; вторая запись `invoices` со `status = 'issued'` для той же
заявки падает на `invoices_one_issued`; `update audit_events` под `app_role`
получает `permission denied`. Это проверка схемы, а не утверждение, что
серверный код уже написан.

Почему суммы в копейках: `numeric` с плавающей точкой в деньгах даёт
`0.1 + 0.2`; целые копейки и `bigint` не дают. `line_total_kopecks` в счёте —
снимок, его нельзя пересчитывать по текущей цене: цена поставщика после
выставления документа может измениться. Для `order_items` сумма строки не
хранится, а вычисляется как `quantity * supplier_offers.unit_price_kopecks`,
поэтому две копии одного числа не расходятся.

`updated_at` обновляется триггером в миграции:

```sql
create function touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger orders_touch before update on orders
  for each row execute function touch_updated_at();
create trigger users_touch before update on users
  for each row execute function touch_updated_at();
```

## 5. Индексы и ограничения

| Индекс                                                         | Зачем                                        |
| -------------------------------------------------------------- | -------------------------------------------- |
| `orders (user_id, created_at desc)`                            | Список «мои заявки» без полного сканирования |
| `orders (status) where status not in ('shipped', 'cancelled')` | Очередь активных заявок менеджера            |
| `order_items (order_id, position)`                             | Сборка карточки в стабильном порядке         |
| `supplier_offers (order_item_id)`                              | Все предложения по позиции                   |
| `invoices (order_id, version desc)`                            | История счетов заявки                        |
| `invoice_lines (invoice_id, position)`                         | Рендер и сверка PDF                          |
| `audit_events (entity_type, entity_id, occurred_at desc)`      | Разбор инцидента по объекту                  |
| `audit_events (occurred_at desc)`                              | Выгрузка за период                           |
| `idempotency_keys (expires_at)`                                | Фоновая чистка старых ключей                 |
| `substitution_decisions (idempotency_key)`                     | Повтор запроса не создаёт второе решение     |

Ограничения важнее индексов: `unique (order_id, position)` не даёт двум
позициям занять одно место, `unique (offer_id)` запрещает два финальных
решения по одному предложению, частичный `invoices_one_issued` не даёт
выставить два действующих счёта даже при гонке. Составной FK
`order_items (selected_offer_id, id)` не даёт выбрать предложение от другой
позиции.

## 6. API

Все ответы — конверт `{data, meta}` из `src/api/contract.ts`; ошибки — тот же
`{error: {code, message, requestId}}`. `requestId` возвращается в заголовке
`X-Request-Id` и пишется в аудит/логи.

| Метод   | Путь                                             | Доступ              | Успех                                     | Ошибки                                                       |
| ------- | ------------------------------------------------ | ------------------- | ----------------------------------------- | ------------------------------------------------------------ |
| `GET`   | `/api/v1/orders`                                 | покупатель          | `200` список своих заявок                 | `401`                                                        |
| `GET`   | `/api/v1/orders/{number}`                        | владелец            | `200` карточка                            | `404`, `401`                                                 |
| `GET`   | `/api/v1/orders/{number}/invoice`                | владелец            | `200` PDF или `302` на короткоживущий URL | `404`, `409` если счёта нет                                  |
| `POST`  | `/api/v1/orders/{number}/substitutions/{itemId}` | владелец            | `200` обновлённая карточка                | `409` устаревшая версия, `422` недопустимое состояние, `404` |
| `POST`  | `/api/v1/webhooks/payments`                      | платёжный провайдер | `200`/`202`, повтор безопасен             | `400` подпись, `409` неизвестное событие                     |
| `GET`   | `/healthz`                                       | без авторизации     | `200 text/plain`                          | —                                                            |
| `GET`   | `/readyz`                                        | внутренняя сеть     | `200` при доступной БД                    | `503`                                                        |
| `PATCH` | `/api/v1/admin/orders/{id}/status`               | менеджер            | `200` карточка                            | `403`, `409`, `422`                                          |

Карточка заявки отдаётся одним запросом: позиции, итоги, счёт, плательщик.
Фронтенд не собирает состояние из трёх ответов и не может увидеть «статус
оплачен, а счёт ещё старый». Заголовки:

```http
Cache-Control: private, no-store
ETag: "ord_853933:7"
X-Request-Id: req_01J...
```

`If-None-Match` поддерживается для карточки, но `no-store` важнее: после
оплаты браузер не должен показывать прошлую версию. Счёт отдаётся либо
потоком с `Content-Disposition: attachment`, либо `302` на подписанный URL
хранилища с TTL 5 минут; публичного `/invoice/*.pdf` на сервере нет.

### Решение по замене

```http
POST /api/v1/orders/853933/substitutions/10
Authorization: Bearer ... (или сессионная cookie)
Idempotency-Key: subst-10-2026-12-22-01
Content-Type: application/json

{ "decision": "approve", "offerId": "3f1c...", "expectedVersion": 7 }
```

Правила:

- `expectedVersion` обязателен. Если заявка уже изменилась — `409` и текущая
  карточка в теле, чтобы клиент показал актуальные цифры и не перезаписал
  чужое решение.
- Повтор с тем же `Idempotency-Key` и тем же телом возвращает сохранённый
  ответ, а не создаёт второе решение. Тот же ключ с другим телом — `409
idempotency_key_reused`.
- `approve` переводит позицию в `matched`, увеличивает состав и создаёт
  **новую** версию счёта. `decline` переводит позицию в `excluded` и оставляет
  действующий счёт на прежний состав.
- Решение принимается только в `awaiting_approval` и только по позиции из
  `status.reason.itemIds`; иначе `422 invalid_state`.

### Ошибки

| HTTP  | `code`                   | Когда                                 |
| ----- | ------------------------ | ------------------------------------- |
| `401` | `unauthorized`           | нет/истекла сессия                    |
| `403` | `forbidden`              | роль не даёт действие                 |
| `404` | `order_not_found`        | нет заявки **или** она чужая          |
| `409` | `version_conflict`       | `expectedVersion` устарел             |
| `409` | `idempotency_key_reused` | ключ уже использован с другим телом   |
| `422` | `invalid_state`          | действие недопустимо на этом этапе    |
| `500` | `internal`               | ошибка сервера, детали только в логах |

## 7. Авторизация и ownership

- Вход — OIDC-провайдер компании или локальная учётная запись; пароль
  хранится только как `argon2id`. Сессия — `__Host-session`, `HttpOnly`,
  `Secure`, `SameSite=Lax`, срок 30 минут, скользящее продление.
- Для `POST` дополнительно требуется CSRF-токен (`X-CSRF-Token`) и проверка
  `Origin`. Токен не кладётся в URL: он попадёт в историю и логи.
- Каждый запрос карточки/счёта фильтруется по `orders.user_id = session.user_id`.
  Чужая заявка — `404`, а не `403`: не подтверждаем существование номера.
- Менеджер работает через отдельную роль и `PATCH /admin/...`; менеджер не
  может выдать себя за покупателя. Все действия менеджера пишутся в аудит с
  `actor_role = 'manager'`.
- Защита в глубину: включённая RLS на `orders`/`order_items`/`invoices` с
  `current_setting('app.user_id')`; приложение выставляет `SET LOCAL
app.user_id` в начале транзакции. RLS не заменяет проверку в коде, а ловит
  забытый `WHERE`.

```sql
alter table orders enable row level security;

create policy orders_owner on orders
  using (user_id = current_setting('app.user_id', true)::uuid);
```

Для фоновых задач и миграций используется отдельная роль с `BYPASSRLS`;
приложение такой роли не получает.

## 8. Счёт: версии и идемпотентность

Счёт — не «поле заявки», а отдельная сущность с версией. Алгоритм выставления:

1. Открыть транзакцию, взять заявку `SELECT ... FOR UPDATE` по
   `(number, user_id)`.
2. Проверить, что состав финальный: нет `sourcing`/`substitution`, все
   `matched`-позиции имеют выбранное предложение.
3. Вычислить сумму по строкам **в копейках** и сверить с ожидаемой суммой
   заявки; расхождение — `500` и инцидент, а не «покажем как есть».
4. Взять `max(version) + 1`, номер `base_number` для первой версии или
   `base_number-N` для следующей; вставить `invoices` со `status = 'issued'`
   и `invoice_lines`-снимком.
5. Перевести предыдущий действующий счёт в `superseded` с
   `superseded_at = now()`; частичный уникальный индекс не даст двум
   `issued` сосуществовать.
6. Сгенерировать PDF из строк, посчитать sha256, загрузить в object storage,
   записать `pdf_object_key` и `pdf_sha256`; только после успешной загрузки
   коммитить.
7. Записать аудит `invoice.issued` с номером, версией и `request_id`.

Повторная доставка запроса или ретрай после таймаута не должна создавать
второй счёт: `Idempotency-Key` возвращает сохранённый ответ, а частичный
уникальный индекс закрывает гонку, если ключ потерян. Повторная генерация PDF
для уже выставленного счёта запрещена: меняется только новая версия.

При согласовании замены появляется **новый** счёт (`DEMO-853933-2`), старый
остаётся в истории со статусом `superseded`. Если до решения по замене другая
позиция уже исключена, выставляется счёт смешанной ветки: `DEMO-853933-3` при
принятой замене или `DEMO-853933-4` при отказе. При исключении позиции
действующий счёт не перевыставляется, если состав не изменился.

## 9. Идемпотентность, гонки и переходы

- **Переходы статусов** — allowlist в сервисе, не `UPDATE ... SET status` из
  контроллера. Например: `received → sourcing`, `sourcing →
awaiting_approval | proposal_ready | cancelled`, `proposal_ready →
paid_preparing | cancelled`, `paid_preparing → shipped`. Прямой переход
  `received → shipped` — `422`.
- **Оплата** приходит вебхуком провайдера. Событие имеет `event_id`;
  уникальный индекс/таблица `payment_events` (или `idempotency_keys` с
  префиксом) не даёт обработать его дважды. Переход в `paid_preparing`
  выполняется только при валидной подписи и совпадении суммы/валюты.
- **Конкурентные решения** по двум позициям одной заявки сериализуются
  блокировкой заявки; клиент получает `409` с актуальной версией, а не
  «последний победил».
- **Фоновые задачи** (истечение сессий, чистка idempotency-ключей, ретраи
  PDF) используют `SELECT ... FOR UPDATE SKIP LOCKED`, чтобы два воркера не
  взяли одну задачу.
- **Транзакция и аудит** коммитятся вместе: если аудит не записался, действие
  не считается successful.

## 10. Безопасность

| Угроза               | Мера                                                                              |
| -------------------- | --------------------------------------------------------------------------------- |
| IDOR / чужая заявка  | Фильтр по `user_id` в каждом запросе + RLS + `404`                                |
| Кража сессии         | `HttpOnly`/`Secure` cookie, короткий TTL, ротация, отзыв при смене пароля         |
| CSRF                 | `SameSite=Lax`, CSRF-токен, проверка `Origin` для `POST`                          |
| XSS                  | React экранирует по умолчанию; нет `dangerouslySetInnerHTML`; CSP из `nginx.conf` |
| SQL-инъекции         | Параметризованные запросы Kysely; никакой конкатенации SQL                        |
| Секреты              | Только env/secret manager; `.env` в `.gitignore`; ротация при утечке              |
| PII в логах          | Логируют `request_id`, id заявки и код ошибки; email/ИНН/адрес не пишутся         |
| Подмена PDF          | sha256 в БД, подписанный URL, проверка при выдаче                                 |
| Брутфорс/абьюз       | Rate limit по IP и пользователю, блокировка после серии неудач                    |
| Уязвимые зависимости | `pnpm audit` в CI, Dependabot, фиксация lock-файла                                |
| Потеря данных        | WAL/PITR, шифрованные бэкапы, проверка восстановления                             |

TLS завершается на прокси; приложение не хранит сертификаты. HSTS и
редирект `http → https` — на прокси. Карточные данные не проходят через
сервис: оплата на hosted-странице провайдера, сервер получает только
подписанный вебхук. Поэтому PCI DSS-периметр минимален, но отказ от
хранения карт нужно явно фиксировать в договоре с провайдером.

## 11. Наблюдаемость

- JSON-логи pino: `ts`, `level`, `request_id`, `user_id` (внутренний id, не
  email), `route`, `status`, `duration_ms`, `error.code`.
- Метрики: `http_request_duration_seconds`, `orders_by_status`,
  `invoice_age_seconds`, `payment_webhook_failures_total`,
  `idempotency_replays_total`.
- Алерты: `5xx > 1%` за 5 минут, `readyz` недоступен 2 минуты, вебхуки
  падают 3 раза подряд, счёт не выставлен через 10 минут после
  `proposal_ready`.
- Трассировка: `traceparent` от прокси до БД; `request_id` — в ответе и
  аудите.

## 12. Резервное копирование и восстановление

Цели для этого домена: **RPO 15 минут, RTO 2 часа** (проектные; уточняются
договором). Бэкап без проверки восстановления не считается бэкапом.

| Что          | Как                                                     | Где                                     | Проверка                                  |
| ------------ | ------------------------------------------------------- | --------------------------------------- | ----------------------------------------- |
| PostgreSQL   | Ежедневный `pg_basebackup` + непрерывная архивация WAL  | Шифрованный object storage, другая зона | Ежеквартальный restore в отдельную БД     |
| PDF-счета    | Версионируемый bucket + репликация                      | Object storage                          | sha256 из `invoices.pdf_sha256` совпадает |
| Секреты      | Secret manager, отдельный бэкап с ограниченным доступом | Вне БД                                  | Восстановление в изолированный контур     |
| Конфигурация | Git-теги и манифесты деплоя                             | Репозиторий                             | `git checkout` тега + rebuild             |

Ежедневный дамп:

```bash
pg_dump --format=custom --no-owner --no-privileges \
  --file="/backup/orders-$(date -u +%Y%m%dT%H%M%SZ).dump" "$DATABASE_URL"
```

Восстановление в новую БД (не поверх рабочей):

```bash
createdb orders_restore
pg_restore --clean --if-exists --no-owner --no-privileges \
  --dbname=orders_restore /backup/orders-20261222T000000Z.dump
psql orders_restore -c "select count(*) from orders;"
psql orders_restore -c "select count(*) from invoices where status = 'issued';"
```

После restore обязательно: сверить количество заявок/счетов с контрольным
снимком, проверить `sha256` нескольких PDF, открыть тестовую заявку через
read-only реплику и прогнать smoke-сценарий. Point-in-time restore делается
в отдельный инстанс с `recovery_target_time`, проверяется, затем
переключается трафик; «восстановили поверх продакшена» — не процедура.

## 13. Миграции и выкладка

- Миграции — только вперёд, отдельным шагом до запуска приложения; откат —
  новая миграция, а не `down`.
- Схема меняется по expand/contract: сначала добавить nullable-колонку/индекс
  `CONCURRENTLY`, выкатить код, потом заполнить и ужесточить ограничение.
- Индексы на больших таблицах — `CREATE INDEX CONCURRENTLY`; в транзакции
  нельзя.
- Изменение enum — отдельная миграция; значение добавляется до кода, который
  его использует.
- Перед деплоем: `migrate --dry-run`, бэкап, проверка свободного места;
  после — `readyz`, smoke, проверка счёта.

## 14. Тесты, которые доказывают схему

- **Контракт:** те же zod-схемы проверяют фикстуры ответов; битый ответ даёт
  `invalid_response`, а не падение компонента.
- **Интеграция с PostgreSQL** (testcontainers): миграции, ограничения,
  частичный уникальный индекс, составной FK, RLS.
- **Права:** покупатель A не читает заявку B; менеджер не выдаёт себя за
  покупателя; счёт без сессии — `401`/`404`.
- **Идемпотентность:** два одинаковых `POST` с одним ключом создают одно
  решение и один счёт; тот же ключ с другим телом — `409`.
- **Конкурентность:** два параллельных согласования дают один `200` и один
  `409`, состав не теряет позицию.
- **Счёт:** сумма PDF-строк равна `invoices.total_kopecks`; повторная
  генерация не меняет `sha256` уже выставленного документа.
- **Аудит:** действие и запись аудита коммитятся вместе; `UPDATE`/`DELETE`
  аудита запрещены роли.
- **Нагрузка:** карточка заявки на 10 позиций — p95 < 300 мс при 100 rps;
  выдача PDF не блокирует транзакции.

## 15. Что именно не реализовано в прототипе

- Нет серверного кода, миграций, авторизации и платёжного провайдера: в
  сдаче статическая сборка и JSON-моки.
- `GET /api/v1/orders/{number}` в демо отдаёт файл из `public/api/v1/orders/`;
  подмена на живой API — адрес в `src/api/index.ts`, а не переписывание
  компонентов.
- Кнопки согласования в демо переключают состояние, а не отправляют решение.
- Даты заявки, история статусов и срок оплаты в контракт не добавлены: в
  учебных данных их нет, а выдуманная дата рано или поздно попала бы в UI.
  Для реального бэкенда это первые поля, которые нужно вернуть.
- RLS, S3, вебхуки и бэкапы описаны как целевое решение; их наличие в
  документе не означает, что они запущены.

Связанные документы: [контракт в README](../README.md#контракт-api-v1),
[runbook](runbook.md).
