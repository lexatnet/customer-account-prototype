import { useCallback, useEffect, useState } from 'react';

import { api } from '../api';
import { ApiError, type OrderResponse } from '../api/contract';

export type OrderLoadState =
  | { status: 'loading' }
  | { status: 'ready'; order: OrderResponse }
  | { status: 'error'; error: ApiError };

function toApiError(error: unknown): ApiError {
  return error instanceof ApiError
    ? error
    : new ApiError({ code: 'network', message: 'Не удалось загрузить заявку', cause: error });
}

/**
 * Загрузка заявки: три состояния вместо «данных нет» и «данные есть».
 * Запрос отменяется при размонтировании и при смене пути — иначе быстрый
 * перебор демо-состояний оставляет гонку, в которой побеждает старый ответ.
 */
export function useOrder(path: string): { state: OrderLoadState; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<OrderLoadState>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();

    setState({ status: 'loading' });

    api
      .fetchOrder(path, controller.signal)
      .then((order) => {
        if (!controller.signal.aborted) {
          setState({ status: 'ready', order });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setState({ status: 'error', error: toApiError(error) });
        }
      });

    return () => {
      controller.abort();
    };
  }, [path, attempt]);

  const retry = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  return { state, retry };
}
