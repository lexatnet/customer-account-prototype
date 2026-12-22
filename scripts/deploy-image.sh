#!/usr/bin/env bash
# Готовит образ прототипа к переносу на сервер.
#
# Почему так, а не «собрать на сервере»: на сервере нет ни репозитория, ни pnpm,
# а docker доступен только через sudo. Поэтому образ собирается здесь из
# закоммиченного дерева, тегируется SHA коммита (видно, что именно развёрнуто)
# и переносится архивом с проверкой sha256 на обеих сторонах.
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

SHA="$(git rev-parse --short=12 HEAD)"
TAG="customer-account-prototype:$SHA"

if [ "${1:-}" = "--check" ]; then
  echo "дерево чистое, тег будет $TAG"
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
архив: $ARCHIVE ($SIZE байт)
sha256: $LOCAL_SHA

перенос на сервер (выполнять из сети, которой разрешён ssh):
  scp $ARCHIVE deploy@192.168.1.6:/tmp/
  ssh deploy@192.168.1.6 'sha256sum /tmp/$(basename "$ARCHIVE")'
  # сверь с $LOCAL_SHA, затем:
  ssh -t deploy@192.168.1.6 'sudo docker load -i /tmp/$(basename "$ARCHIVE")'
EOF
