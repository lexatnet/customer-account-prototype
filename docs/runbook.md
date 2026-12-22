# Runbook: демо, образ и восстановление

Документ для того, кто дежурит по этой сдаче. Он отвечает на четыре вопроса:
что считается здоровым, как выкатить новую версию, как откатиться и что делать,
если сломались страница, API-ответ, счёт или контейнер.

Сейчас в прототипе две площадки:

| Площадка | Что это                          | Адрес/артефакт                                                                  | Ответственный контур |
| -------- | -------------------------------- | ------------------------------------------------------------------------------- | -------------------- |
| Демо     | GitHub Pages, статическая сборка | https://lexatnet.github.io/customer-account-prototype/                          | GitHub Actions       |
| Образ    | Docker + nginx на сервере        | `customer-account-prototype:$(git rev-parse HEAD)` из `scripts/deploy-image.sh` | владелец сервера     |

Серверного API в сдаче нет: `public/api/v1/orders/*.json` — часть статической
сборки. Если в логах ищут «бэкенд», сначала проверьте, что речь не о моках.
Проектная схема сервера — [backend.md](backend.md).

В командах ниже имена заглавными (`ПРЕДЫДУЩИЙ_ПОЛНЫЙ_SHA`, `ПЛОХОЙ_КОММИТ`,
`DEPLOY_USER`, `DEPLOY_HOST`) — значения, которые подставляет дежурный.
Угловых скобок нет намеренно: команды должны копироваться в bash без
редиректов.

## 1. Быстрый статус за пять минут

Из корня репозитория:

```bash
git status --short
git rev-parse HEAD
git ls-remote github refs/heads/master
curl -fsS -o /dev/null -w 'page %{http_code} %{content_type}\n' \
  https://lexatnet.github.io/customer-account-prototype/
curl -fsS -o /dev/null -w 'pdf %{http_code} %{content_type} %{size_download}\n' \
  https://lexatnet.github.io/customer-account-prototype/invoice/invoice-demo.pdf
curl -fsS -o /dev/null -w 'health %{http_code}\n' http://127.0.0.1:8080/healthz
docker compose -f docker-compose.yml ps
```

Ожидаемо: дерево чистое, local и remote совпадают, страница `200
text/html`, PDF `200 application/pdf` 37 985 Б, health `200`, контейнер
`Up (healthy)`. Если local и remote разошлись, сначала выясните, какой
коммит опубликован, а не правьте код.

Проверка последнего workflow:

```bash
curl -fsS 'https://api.github.com/repos/lexatnet/customer-account-prototype/actions/runs?per_page=3' \
  | python3 -c "import sys,json; [print(r['id'], r['name'], r['head_sha'][:7], r['status'], r['conclusion']) for r in json.load(sys.stdin)['workflow_runs']]"
```

Нужен последний `Deploy to GitHub Pages` со `status=completed` и
`conclusion=success`; job `quality` должен быть зелёным **до** `build`.

## 2. Выкатка на GitHub Pages

1. Убедиться, что локально зелёные гейты:

   ```bash
   pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm build && pnpm e2e
   ```

2. Проверить, что `master` — тот коммит, который хотите опубликовать:
   `git log --oneline -3`.
3. Push: `git push github master`.
4. Открыть Actions → `Deploy to GitHub Pages`. Порядок job'ов:
   `quality` → `build` → `deploy`. Если `quality` упал, `build` не начнётся;
   публиковать вручную артефакт в обход не нужно.
5. Дождаться `deploy` success и проверить живой URL, а не только зелёный
   workflow:

   ```bash
   curl -fsS -o /dev/null -w '%{http_code} %{content_type}\n' \
     https://lexatnet.github.io/customer-account-prototype/
   curl -fsS -o /dev/null -w '%{http_code} %{content_type} %{size_download}\n' \
     https://lexatnet.github.io/customer-account-prototype/invoice/invoice-demo.pdf
   ```

6. Проверить снимок из задания: `?state=sourcing` открывается, h1
   «Заявка №853933», в селекте «Подбор», счёта нет.

Ручной запуск без push: Actions → Deploy to GitHub Pages → Run workflow.
Он пересоберёт текущий `master`; для старого коммита нужен отдельный
workflow_dispatch с указанием SHA, в текущей конфигурации его нет — откат
Pages делается через revert (см. ниже).

### Если Pages не обновился

| Симптом                | Проверка                                | Действие                                                                                                                                               |
| ---------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `configure-pages` упал | Settings → Pages → Source               | Включить GitHub Actions; без этого job не находит site                                                                                                 |
| 404 на всей странице   | workflow `deploy` status, artifact      | Перезапустить deploy; проверить, что артефакт собран с `BASE_PATH=/customer-account-prototype/`                                                        |
| 404 только на ассетах  | `curl` по `/assets/...` из `index.html` | Проверить `BASE_PATH`; локальная сборка с `/` не подходит для Pages                                                                                    |
| PDF 404                | `curl` по пути счёта                    | Проверить `public/invoice/` в коммите и `BASE_PATH`                                                                                                    |
| Страница старая        | `curl -sI` и `Cache-Control`            | `index.html` и API отдаются с `no-cache`; жёсткое обновление браузера не должно быть единственным лечением — проверьте, что deploy действительно новый |

## 3. Выкатка образа на сервер

Предполагается, что на сервере есть Docker, compose и каталог с
`docker-compose.yml` из репозитория. Адрес и ssh-пользователь задаются
переменными; в репозитории их нет.

Локально, из чистого дерева:

```bash
scripts/deploy-image.sh
```

Скрипт:

- проверяет, что дерево чистое и нет незавершённого rebase;
- берёт **полный** SHA (`git rev-parse HEAD`);
- собирает `customer-account-prototype:$SHA`;
- сохраняет `.tmp/customer-account-prototype-$SHA.tar` и `.sha256`;
- печатает `IMAGE_TAG=$SHA`, команды `scp`/`ssh` (если задан
  `DEPLOY_HOST`) и команды `docker load`/`compose up`.

Перенос и запуск:

```bash
scp .tmp/customer-account-prototype-$(git rev-parse HEAD).tar \
  "$DEPLOY_USER@$DEPLOY_HOST:/tmp/"
ssh "$DEPLOY_USER@$DEPLOY_HOST" \
  "sha256sum /tmp/customer-account-prototype-$(git rev-parse HEAD).tar"
# сверьте вывод с локальным .sha256
ssh -t "$DEPLOY_USER@$DEPLOY_HOST" \
  "sudo docker load -i /tmp/customer-account-prototype-$(git rev-parse HEAD).tar"
```

На сервере, в каталоге compose:

```bash
IMAGE_TAG="$(git rev-parse HEAD)" docker compose up -d --no-build
docker compose ps
docker compose exec web wget -q -O /dev/null http://127.0.0.1/healthz
```

`latest` при выкатке не используется: по `docker images` должно быть видно
`customer-account-prototype:$(git rev-parse HEAD)`, а не «какой-то latest». Если тег
не совпадает с коммитом, выкатка не считается выполненной.

Проверка снаружи (подставьте свой домен/порт):

```bash
curl -fsS -o /dev/null -w 'page %{http_code} %{content_type}\n' https://example.invalid/
curl -fsS -o /dev/null -w 'health %{http_code}\n' https://example.invalid/healthz
curl -fsS -o /dev/null -w 'pdf %{http_code} %{content_type} %{size_download}\n' \
  https://example.invalid/invoice/invoice-demo.pdf
```

`example.invalid` — намеренный плейсхолдер для внешнего домена, а не адрес
конкретного сервера. В рабочем runbook владельца он заменяется доменом
контура; в публичном репозитории личных адресов нет.

## 4. Откат

### Docker: предыдущий тег без пересборки

```bash
docker images --format '{{.Repository}}:{{.Tag}}\t{{.CreatedAt}}' \
  | grep customer-account-prototype
```

Выберите предыдущий **полный SHA** и выполните:

```bash
IMAGE_TAG=ПРЕДЫДУЩИЙ_ПОЛНЫЙ_SHA docker compose up -d --no-build
docker compose ps
curl -fsS -o /dev/null -w 'health %{http_code}\n' http://127.0.0.1:8080/healthz
curl -fsS -o /dev/null -w 'page %{http_code}\n' http://127.0.0.1:8080/
```

Compose пересоздаст контейнер, потому что изменился образ; сборка не
запускается. Если откат не поднялся, верните предыдущий тег и разбирайте
причину, не оставляйте контейнер в состоянии `Restarting`.

Проверка, что откат действительно применился:

```bash
docker inspect -f '{{.Config.Image}}' customer-account-prototype
docker compose logs --tail=100 web
```

### GitHub Pages: revert коммита

Pages публикует текущий `master`; отдельного «предыдущего артефакта» нет.
Безопасный откат — новый коммит, отменяющий изменение, затем push:

```bash
git revert --no-edit ПЛОХОЙ_КОММИТ
git push github master
```

Для отката нескольких коммитов используйте `git revert --no-commit` по
диапазону и один коммит. Не делайте force-push в `master`, если не уверены,
что никто не успел забрать историю: переписывание ломает ссылки на коммиты
в Actions.

## 5. Здоровье и метрики

| Проверка                         | Ожидание                                  | Что значит отклонение          |
| -------------------------------- | ----------------------------------------- | ------------------------------ |
| `GET /healthz`                   | `200 ok`, `text/plain`                    | nginx жив, но не проверяет API |
| `GET /`                          | `200 text/html`, h1 «Заявка №853933»      | страница или сборка            |
| `GET /api/v1/orders/853933.json` | `200 application/json`, `data.items` — 10 | мок/путь/base                  |
| `GET /invoice/invoice-demo.pdf`  | `200 application/pdf`, 37 985 Б           | PDF/путь/кэш                   |
| `docker compose ps`              | `Up (healthy)`                            | контейнер или healthcheck      |
| Actions `quality`                | success                                   | типы/линт/тесты/e2e            |

В контейнере healthcheck настроен на `wget http://127.0.0.1/healthz`
(интервал 30 с, таймаут 3 с, 3 попытки, start period 5 с). Если health
красный, смотрите `docker inspect`:

```bash
docker inspect -f '{{json .State.Health}}' customer-account-prototype | python3 -m json.tool
```

`/healthz` намеренно не проверяет API: у статики нет зависимости от БД.
Когда появится серверный API, рядом нужен `/readyz`, который проверяет БД и
обязательные зависимости, а `/healthz` остаётся liveness-пробой.

## 6. Логи

```bash
docker compose logs -f --tail=200 web
docker compose logs --since=30m web | grep -iE 'error|crit|panic' || true
```

- nginx access/error пишет в stdout/stderr контейнера; `docker compose logs`
  их показывает.
- В логах не должно быть email, ИНН, адресов и содержимого заявок. Если
  такое появилось — это инцидент, а не «нормальный debug».
- Для API-запросов ищите `request_id`; он же возвращается в заголовке
  `X-Request-Id` и попадает в аудит (см. backend.md).
- Логи GitHub Pages недоступны как серверные: для разбора смотрите job
  `build`/`deploy` в Actions и артефакт `github-pages`.

## 7. TLS и прокси

Приложение слушает HTTP на 80 внутри контейнера; TLS завершает внешний
прокси. Пример для Caddy:

```caddyfile
demo.example.com {
  encode gzip
  header {
    Strict-Transport-Security "max-age=31536000; includeSubDomains"
    X-Content-Type-Options nosniff
    Referrer-Policy strict-origin-when-cross-origin
  }
  reverse_proxy 127.0.0.1:8080
}
```

Для nginx — `proxy_pass http://127.0.0.1:8080;` и
`proxy_set_header X-Forwarded-Proto $scheme;`. Не публикуйте порт 8080 в
интернет: compose уже слушает только `127.0.0.1`.

Проверка сертификата:

```bash
curl -fsSI https://example.invalid/ | grep -Ei 'strict-transport|server|content-type'
openssl s_client -connect example.invalid:443 -servername example.invalid </dev/null 2>/dev/null \
  | openssl x509 -noout -dates -subject
```

Продление сертификата — задача прокси (Caddy делает автоматически, nginx —
certbot/acme.sh). Просроченный сертификат выглядит как «демо не открывается»
без единой ошибки в приложении.

## 8. Бэкап и восстановление

### Что есть сейчас

- Исходники и PDF — в git; тег коммита и есть версия релиза.
- Образ воспроизводится из коммита: `docker build` / `deploy-image.sh`.
- Отдельной БД у прототипа нет, поэтому «бэкап БД» для текущей сдачи — это
  бэкап репозитория и артефакта образа, а не `pg_dump`.

### Что будет с серверным API

Целевая процедура — в [backend.md](backend.md#12-резервное-копирование-и-восстановление):
ежедневный `pg_dump`/base backup, WAL для PITR, шифрованные копии в другой
зоне, проверка restore в отдельную БД. Минимум перед включением трафика:

```bash
pg_dump --format=custom --no-owner --no-privileges \
  --file="/backup/orders-$(date -u +%Y%m%dT%H%M%SZ).dump" "$DATABASE_URL"
createdb orders_restore
pg_restore --clean --if-exists --no-owner --no-privileges \
  --dbname=orders_restore /backup/orders-20261222T000000Z.dump
```

После restore: counts, `sha256` PDF, smoke-заявка, только потом переключение
трафика. RPO/RTO — проектные 15 минут/2 часа, пока БД нет — не измеряются.

### Восстановление текущего демо

```bash
git checkout ПРЕДЫДУЩИЙ_ПОЛНЫЙ_SHA
pnpm install --frozen-lockfile
pnpm build
# для Pages — push/revert; для сервера — deploy-image.sh и IMAGE_TAG
```

Если потерян `.tmp`-архив образа, его не нужно искать: он пересобирается из
того же коммита. Если потерян PDF, он лежит в git (`public/invoice/`) и
пересобирается `pnpm invoice:pdf`.

## 9. Инциденты: таблица действий

| Симптом                               | Вероятная причина                              | Первое действие                                                                     |
| ------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------- |
| 404 на странице Pages                 | Pages выключен, неверный base, старый артефакт | Проверить job `build`, `BASE_PATH`, Settings → Pages                                |
| Пустой экран, консоль 404 на JS       | Сборка под `/`, а хостинг под подкаталогом     | Пересобрать с `BASE_PATH=/customer-account-prototype/`; проверить `dist/index.html` |
| PDF 404                               | Файл не попал в `dist/`, неверный путь         | `curl` по `/invoice/...`, проверить `public/invoice` и `BASE_PATH`                  |
| «Заявка не найдена» на живой странице | API-путь ушёл в SPA-фолбэк                     | `curl -H 'accept: application/json'`; проверить `public/api` и base                 |
| `Up (unhealthy)`                      | nginx не отвечает/healthcheck                  | `docker inspect .State.Health`, `logs`, `exec wget`                                 |
| Порт 8080 занят                       | старый контейнер/чужой процесс                 | `docker ps`, `ss -ltnp`; не убивайте чужой процесс без разбора                      |
| 502 от прокси                         | контейнер не слушает/упал                      | `docker compose ps`, `logs`, `curl 127.0.0.1:8080/healthz`                          |
| Счёт не скачивается, но страница жива | `download`/content-type/путь                   | `curl -I` файла, проверить `Content-Disposition` и размер                           |
| После релиза старые ассеты 404        | кэш `index.html`/неверный base                 | `Cache-Control: no-cache` на HTML, проверить манифест сборки                        |
| Actions зелёный, а демо старое        | deploy не завершился/Pages CDN                 | Проверить run и `head_sha`, затем curl с `Cache-Control: no-cache`                  |

Для любого инцидента фиксируйте: время (UTC), коммит, URL, код ответа,
`request_id`, что уже пробовали. Без этого разбор превращается в пересказ.

## 10. Плановые операции

| Операция                | Частота                       | Проверка                                              |
| ----------------------- | ----------------------------- | ----------------------------------------------------- |
| Обновление зависимостей | по Dependabot/раз в месяц     | полный `pnpm`-гейт, e2e, axe                          |
| Пересборка образа       | на каждый релиз               | `deploy-image.sh --check`, sha256, health             |
| Проверка TLS            | ежемесячно/по алерту          | `openssl s_client`, дата истечения                    |
| Проверка restore        | ежеквартально (когда есть БД) | restore в отдельную БД + smoke                        |
| Ротация секретов        | при утечке/90 дней            | сессия инвалидируется, вебхуки принимают новый секрет |
| Чистка старых образов   | по месту на диске             | оставить текущий и предыдущий тег для отката          |

## 11. Что не покрыто этим runbook

- Реальная оплата, вебхуки и PCI-периметр — только проект в backend.md.
- Авторизация покупателя и менеджера в прототипе не реализована.
- Алертинг и SLO для статического демо не настроены: доступность Pages —
  зона GitHub; для образа нужен внешний монитор на `/healthz`.
- Домен и TLS-сертификат в публичном репозитории не указаны: это
  инфраструктура владельца, а не часть сдачи.
