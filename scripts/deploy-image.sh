#!/usr/bin/env bash
# Готовит образ прототипа к переносу на сервер.
#
# Почему так, а не «собрать на сервере»: на сервере нет ни репозитория, ни pnpm.
# Поэтому образ собирается здесь из закоммиченного дерева, тегируется SHA
# коммита (видно, что именно развёрнуто) и переносится архивом с проверкой
# sha256 на обеих сторонах. Адрес сервера и ssh-пользователь задаются
# окружением и не хранятся в репозитории.
#
#   scripts/deploy-image.sh            собрать, сохранить tar и sha256
#   scripts/deploy-image.sh --check    только проверить, что дерево чистое
set -euo pipefail

cd "$(dirname "$0")/.."

if [ -n "$(git status --porcelain)" ]; then
  echo "дерево грязное: образ должен соответствовать коммиту" >&2
  git status --short >&2
  exit 1
fi

SHA="$(git rev-parse HEAD)"
TAG="customer-account-prototype:$SHA"
DEPLOY_USER="${DEPLOY_USER:-deploy}"
DEPLOY_HOST="${DEPLOY_HOST:-}"
PREVIOUS_TAG="${PREVIOUS_TAG:-}"
ROLLBACK_TAG="${PREVIOUS_TAG:-ПРЕДЫДУЩИЙ_SHA}"

if [ "${1:-}" = "--check" ]; then
  echo "дерево чистое, тег будет $TAG"
  echo "IMAGE_TAG=$SHA"
  exit 0
fi

ARCHIVE=".tmp/customer-account-prototype-$SHA.tar"
mkdir -p .tmp

echo "сборка $TAG"
docker build -t "$TAG" .

echo "архив $ARCHIVE"
docker save -o "$ARCHIVE" "$TAG"

SIZE="$(stat -c %s "$ARCHIVE")"
LOCAL_SHA="$(sha256sum "$ARCHIVE" | awk '{print $1}')"
printf '%s  %s\n' "$LOCAL_SHA" "$(basename "$ARCHIVE")" > "$ARCHIVE.sha256"

cat <<EOF

образ готов: $TAG
IMAGE_TAG=$SHA
архив: $ARCHIVE ($SIZE байт)
sha256: $LOCAL_SHA

EOF

if [ -n "$DEPLOY_HOST" ]; then
  cat <<EOF
перенос на сервер:
  scp "$ARCHIVE" "$DEPLOY_USER@$DEPLOY_HOST:/tmp/"
  ssh "$DEPLOY_USER@$DEPLOY_HOST" 'sha256sum /tmp/$(basename "$ARCHIVE")'
  # сверь с $LOCAL_SHA, затем:
  ssh -t "$DEPLOY_USER@$DEPLOY_HOST" 'sudo docker load -i /tmp/$(basename "$ARCHIVE")'

на сервере, рядом с docker-compose.yml:
  IMAGE_TAG=$SHA docker compose up -d --no-build
  docker compose ps
  docker compose exec web wget -q -O /dev/null http://127.0.0.1/healthz

откат на предыдущий тег без пересборки:
  IMAGE_TAG=$ROLLBACK_TAG docker compose up -d --no-build
EOF
else
  cat <<EOF
перенос на сервер: адрес не задан, поэтому команды не печатаются.
Задайте DEPLOY_USER и DEPLOY_HOST (ssh-доступ) и повторите скрипт:
  DEPLOY_USER=deploy DEPLOY_HOST=server.example scripts/deploy-image.sh

на сервере, рядом с docker-compose.yml:
  IMAGE_TAG=$SHA docker compose up -d --no-build
EOF
fi
