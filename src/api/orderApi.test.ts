import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { ApiError } from './contract';
import { createOrderApi } from './orderApi';
import type { Transport } from './transport';

function transportReturning(payload: unknown): Transport {
  return {
    getJson: async () => payload,
  };
}

const validOrder = {
  data: {
    id: 'ord_853933',
    number: '853933',
    status: { key: 'received', requiresAction: false },
    payment: { status: 'unpaid' },
    totals: { matchedCount: 0, totalCount: 1, matchedAmount: { amount: 0, currency: 'RUB' } },
    items: [{ id: 1, requested: { name: 'Труба', quantity: 1, unit: 'шт.' }, state: 'sourcing' }],
    invoice: null,
    customer: {
      name: 'ООО «Учебный покупатель»',
      inn: '0000000000',
      kpp: '000000000',
      address: 'Учебный адрес, дом 0',
      email: 'buyer@example.com',
    },
    links: { self: '/api/v1/orders/853933' },
  },
  meta: { apiVersion: '1', demo: true, notice: 'Учебные данные' },
};

describe('клиент заявки', () => {
  it('отдаёт проверенный ответ', async () => {
    const api = createOrderApi(transportReturning(validOrder));

    const response = await api.fetchOrder('api/v1/orders/853933.json');

    expect(response.data.number).toBe('853933');
    expect(response.data.invoice).toBeNull();
  });

  it('не пускает дальше ответ, нарушивший контракт', async () => {
    const broken = structuredClone(validOrder) as Record<string, unknown>;
    delete (broken.data as Record<string, unknown>).status;

    const api = createOrderApi(transportReturning(broken));

    await expect(api.fetchOrder('api/v1/orders/853933.json')).rejects.toBeInstanceOf(ApiError);
    await expect(api.fetchOrder('api/v1/orders/853933.json')).rejects.toMatchObject({
      code: 'invalid_response',
      issues: [expect.stringContaining('data.status')],
    });
  });

  it('пробрасывает ошибку транспорта как есть', async () => {
    const api = createOrderApi({
      getJson: async () => {
        throw new ApiError({ code: 'network', message: 'нет связи' });
      },
    });

    await expect(api.fetchOrder('api/v1/orders/853933.json')).rejects.toMatchObject({
      code: 'network',
    });
  });

  it('проходит весь путь на настоящих мок-файлах из public/', async () => {
    const read = (file: string): Transport => ({
      getJson: async () =>
        JSON.parse(
          readFileSync(join(process.cwd(), 'public/api/v1/orders', file), 'utf8'),
        ) as unknown,
    });

    const shipped = await createOrderApi(read('853933.shipped.json')).fetchOrder(
      'api/v1/orders/853933.shipped.json',
    );
    const awaiting = await createOrderApi(read('853933.awaiting_approval.json')).fetchOrder(
      'api/v1/orders/853933.awaiting_approval.json',
    );

    // Отгруженный заказ идёт по ветке отказа: девять позиций, счёт на 131 786 ₽.
    expect(shipped.data.status.key).toBe('shipped');
    expect(shipped.data.payment.status).toBe('paid');
    expect(shipped.data.totals.matchedAmount.amount).toBe(13_178_600);
    expect(shipped.data.invoice?.number).toBe('DEMO-853933');

    // Согласование: замена есть, в итог она ещё не входит, счёта нет.
    expect(awaiting.data.totals.matchedAmount.amount).toBe(13_178_600);
    expect(awaiting.data.invoice).toBeNull();
    expect(awaiting.data.items.find((item) => item.id === 10)?.state).toBe('substitution');
  });
});
