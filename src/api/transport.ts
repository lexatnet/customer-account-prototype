import { ApiError, KNOWN_ERROR_CODES, apiErrorBodySchema, type ApiErrorCode } from './contract';

/**
 * Транспорт — единственное место, где живёт сеть. Всё, что выше, получает
 * либо разобранный JSON, либо `ApiError` с кодом: компоненты не должны знать
 * ни про HTTP-статусы, ни про `fetch`.
 */

export interface Transport {
  getJson(path: string, signal?: AbortSignal): Promise<unknown>;
}

export interface HttpTransportOptions {
  /** База запросов: `/` локально, `/customer-account-prototype/` на Pages. */
  baseUrl: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 8000;

function joinUrl(baseUrl: string, path: string): string {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;

  return `${base}${path.replace(/^\/+/, '')}`;
}

/** Код и человекочитаемый текст из тела ошибки сервера, если тело по контракту. */
function errorFromBody(body: unknown): { code: ApiErrorCode; message: string } | null {
  const parsed = apiErrorBodySchema.safeParse(body);

  if (!parsed.success) {
    return null;
  }

  const code = parsed.data.error.code;

  return KNOWN_ERROR_CODES.includes(code as ApiErrorCode)
    ? { code: code as ApiErrorCode, message: parsed.data.error.message }
    : null;
}

export function createHttpTransport({
  baseUrl,
  fetchImpl = fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}: HttpTransportOptions): Transport {
  return {
    async getJson(path, signal) {
      const controller = new AbortController();
      const timeout = setTimeout(() => {
        controller.abort(new DOMException('timeout', 'TimeoutError'));
      }, timeoutMs);

      const abortFromCaller = () => {
        controller.abort(signal?.reason);
      };
      signal?.addEventListener('abort', abortFromCaller, { once: true });

      try {
        const response = await fetchImpl(joinUrl(baseUrl, path), {
          signal: controller.signal,
          headers: { accept: 'application/json' },
        });

        const body: unknown = await response.json().catch(() => undefined);

        if (!response.ok) {
          const serverError = errorFromBody(body);

          throw new ApiError({
            code: serverError?.code ?? (response.status === 404 ? 'order_not_found' : 'internal'),
            // Показываем текст сервера: он адресован пользователю, машинный
            // код ошибки он всё равно не разберёт.
            message:
              serverError?.message ??
              `Сервер ответил ${response.status} ${response.statusText}`.trim(),
            status: response.status,
          });
        }

        if (body === undefined) {
          throw new ApiError({
            code: 'invalid_response',
            message: 'Ответ сервера не является JSON',
            status: response.status,
          });
        }

        return body;
      } catch (error) {
        if (error instanceof ApiError) {
          throw error;
        }

        // Отмена вызывающей стороной — не ошибка приложения: компонент ушёл со страницы.
        if (signal?.aborted === true) {
          throw new DOMException('Отменено', 'AbortError');
        }

        if (controller.signal.reason instanceof DOMException) {
          throw new ApiError({
            code: 'timeout',
            message: `Сервер не ответил за ${timeoutMs} мс`,
            cause: error,
          });
        }

        throw new ApiError({
          code: 'network',
          message: 'Не удалось связаться с сервером',
          cause: error,
        });
      } finally {
        clearTimeout(timeout);
        signal?.removeEventListener('abort', abortFromCaller);
      }
    },
  };
}
