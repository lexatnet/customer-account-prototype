import { parseDemoNetworkMode, withDemoNetwork } from './demo';
import { createOrderApi } from './orderApi';
import { createHttpTransport } from './transport';

/**
 * Номер заявки в демо фиксирован: в настоящем кабинете он приходит из маршрута
 * или сессии, а здесь страница одна и заявка одна.
 */
export const DEMO_ORDER_NUMBER = '853933';

/**
 * Сборка клиента: база — `BASE_URL` сборки (корень локально, подкаталог Pages),
 * транспорт — `fetch` с демо-обёрткой из `?api=`.
 */
export const api = createOrderApi(
  createHttpTransport({
    baseUrl: import.meta.env.BASE_URL,
    fetchImpl: withDemoNetwork(
      parseDemoNetworkMode(new URLSearchParams(window.location.search).get('api')),
      fetch,
    ),
  }),
);
