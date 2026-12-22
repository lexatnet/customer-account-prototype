import { ApiError, formatIssues, orderResponseSchema, type OrderResponse } from './contract';
import { toOrder } from './mapper';
import { collectOrderProblems } from '../domain/validate';
import type { Transport } from './transport';

/**
 * Клиент заявки: один запрос и проверка ответа схемой. Проверка стоит именно
 * здесь — на границе, а не в компонентах: дальше по коду идёт уже проверенный
 * `OrderResponse`, и `unknown` никуда не протекает.
 */
export interface OrderApi {
  fetchOrder(path: string, signal?: AbortSignal): Promise<OrderResponse>;
}

export function createOrderApi(transport: Transport): OrderApi {
  return {
    async fetchOrder(path, signal) {
      const payload = await transport.getJson(path, signal);
      const result = orderResponseSchema.safeParse(payload);

      if (!result.success) {
        throw new ApiError({
          code: 'invalid_response',
          message: 'Ответ сервера не соответствует контракту',
          issues: formatIssues(result.error),
        });
      }

      // Схема проверяет форму, а связность (сумма строк = итог, номера уникальны) —
      // здесь, на границе: до компонентов расхождение не должно доходить молча.
      const problems = collectOrderProblems(toOrder(result.data));

      if (problems.length > 0) {
        throw new ApiError({
          code: 'invalid_response',
          message: 'Ответ сервера внутренне противоречив',
          issues: problems,
        });
      }

      return result.data;
    },
  };
}
