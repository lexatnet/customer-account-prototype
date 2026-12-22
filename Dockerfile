# Сборка и отдача разделены: Node нужен только чтобы собрать статику,
# в рантайме остаётся nginx — приложению нечего исполнять на сервере.

FROM node:22-alpine AS build

WORKDIR /app
ENV CI=1

# pnpm берётся из packageManager в package.json — одна версия локально и в образе.
RUN corepack enable

# Сначала манифесты: слой с зависимостями переиспользуется, пока не менялся lock-файл.
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

# Исходники. materials/ нужны сборке: из них генератор делает ответы API.
COPY . .

# BASE_PATH=/ — приложение живёт в корне домена. Под подкаталог передаётся
# аргументом: docker build --build-arg BASE_PATH=/account/ .
ARG BASE_PATH=/
ENV BASE_PATH=${BASE_PATH}

RUN pnpm build

FROM nginx:1.29-alpine AS runtime

# Свой конфиг вместо дефолтного: SPA-фолбэк, кэш по типам файлов, gzip.
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/healthz || exit 1
