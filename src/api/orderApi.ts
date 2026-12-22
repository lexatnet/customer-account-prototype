import { ApiError, formatIssues, orderResponseSchema, type OrderResponse } from './contract';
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

      return result.data;
    },
  };
}
