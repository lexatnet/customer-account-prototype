import { describe, expect, it } from 'vitest';

import { formatIssues, orderResponseSchema, type OrderResponse } from './contract';

function validPayload(): OrderResponse {
  return {
    data: {
      id: 'ord_853933',
      number: '853933',
      status: {
        key: 'needs_clarification',
        requiresAction: true,
        reason: { code: 'item_clarification', itemIds: [10] },
      },
      payment: { status: 'unpaid' },
      totals: {
        matchedCount: 1,
        totalCount: 2,
        matchedAmount: { amount: 493600, currency: 'RUB' },
      },
      items: [
        {
          id: 1,
          requested: { name: 'Труба PPR DN20', quantity: 4, unit: 'шт' },
          state: 'matched',
          offer: {
            supplier: { name: 'Поставщик', sku: 'SKU-1' },
            unitPrice: { amount: 123400, currency: 'RUB' },
            lineTotal: { amount: 493600, currency: 'RUB' },
            eta: { minDays: 2, maxDays: 3 },
          },
        },
        {
          id: 10,
          requested: { name: 'Тройник DN160/110 45°', quantity: 4, unit: 'шт' },
          state: 'sourcing',
        },
      ],
      invoice: {
        number: 'DEMO-853933',
        downloadUrl: '/invoice/invoice-demo.pdf',
        training: true,
        total: { amount: 493600, currency: 'RUB' },
      },
      customer: {
        name: 'ООО «Учебный покупатель»',
        inn: '0000000000',
        kpp: '000000000',
        address: 'Учебный адрес, дом 0',
        email: 'buyer@example.com',
      },
      links: { self: '/api/v1/orders/853933' },
    },
    meta: {
      apiVersion: '1',
      demo: true,
      notice: 'Вымышленные учебные реквизиты. Не для реальных платежей.',
    },
  };
}

function issuesOf(mutate: (payload: OrderResponse) => void): string[] {
  const payload = validPayload();
  mutate(payload);
  const result = orderResponseSchema.safeParse(payload);

  return result.success ? [] : formatIssues(result.error);
}

describe('контракт v1', () => {
  it('принимает полный ответ заявки', () => {
    const result = orderResponseSchema.safeParse(validPayload());

    expect(result.success).toBe(true);
  });

  it('требует состояние заявки — его нет в данных задания', () => {
    const issues = issuesOf((payload) => {
      delete (payload.data as { status?: unknown }).status;
    });

    expect(issues).toContain('data.status: Invalid input: expected object, received undefined');
  });

  it('не пропускает отрицательную сумму', () => {
    const issues = issuesOf((payload) => {
      payload.data.totals.matchedAmount.amount = -1;
    });

    expect(issues.join('\n')).toMatch(/data\.totals\.matchedAmount\.amount/);
  });

  it('не пропускает чужую валюту', () => {
    const issues = issuesOf((payload) => {
      payload.data.totals.matchedAmount.currency = 'USD' as 'RUB';
    });

    expect(issues.join('\n')).toMatch(/data\.totals\.matchedAmount\.currency/);
  });

  it('не даёт прочитать предложение у неподобранной позиции', () => {
    const issues = issuesOf((payload) => {
      payload.data.items[1] = {
        id: 10,
        requested: { name: 'Тройник DN160/110 45°', quantity: 4, unit: 'шт' },
        state: 'matched',
      } as never;
    });

    expect(issues.join('\n')).toMatch(/data\.items\.1/);
  });

  it('проверяет порядок сроков поставки', () => {
    const issues = issuesOf((payload) => {
      const [item] = payload.data.items;

      if (item?.state === 'matched') {
        item.offer.eta = { minDays: 5, maxDays: 2 };
      }
    });

    expect(issues.join('\n')).toMatch(/data\.items\.0\.offer\.eta/);
  });

  it('пропускает незнакомый этап: сервер может добавить свой, клиент не должен падать', () => {
    const issues = issuesOf((payload) => {
      payload.data.status.key = 'brand_new_stage';
    });

    expect(issues).toEqual([]);
  });

  it('принимает исключённую позицию без предложения', () => {
    const payload = validPayload();
    payload.data.items[1] = {
      id: 10,
      requested: { name: 'Тройник DN160/110 45°', quantity: 4, unit: 'шт' },
      state: 'excluded',
      reason: { code: 'not_sourced' },
    };

    const result = orderResponseSchema.safeParse(payload);

    expect(result.success).toBe(true);
  });

  it('не принимает неизвестное состояние позиции', () => {
    const issues = issuesOf((payload) => {
      payload.data.items[1] = {
        id: 10,
        requested: { name: 'Тройник DN160/110 45°', quantity: 4, unit: 'шт' },
        state: 'returned',
      } as never;
    });

    expect(issues.join('\n')).toMatch(/data\.items\.1/);
  });

  it('игнорирует лишние поля ответа, но не отдаёт их клиенту', () => {
    const payload = validPayload();
    Object.assign(payload.data.items[1] as Record<string, unknown>, {
      offer: { unitPrice: { amount: 1, currency: 'RUB' } },
      unknownField: true,
    });

    const result = orderResponseSchema.parse(payload);

    expect(result.data.items[1]).not.toHaveProperty('offer');
    expect(result.data.items[1]).not.toHaveProperty('unknownField');
  });
});
