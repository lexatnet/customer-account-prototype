import { describe, expect, it } from 'vitest';

import { orderResponseSchema } from './contract';
import { toOrder } from './mapper';

function payload(overrides: (data: Record<string, unknown>) => void = () => {}): unknown {
  const data: Record<string, unknown> = {
    id: 'ord_853933',
    number: '853933',
    status: {
      key: 'needs_clarification',
      requiresAction: true,
      reason: { code: 'item_clarification', itemIds: [3] },
    },
    payment: { status: 'unpaid' },
    totals: { matchedCount: 1, totalCount: 3, matchedAmount: { amount: 200_000, currency: 'RUB' } },
    items: [
      {
        id: 1,
        requested: { name: 'Труба ПНД Ду110', quantity: 2, unit: 'шт.' },
        state: 'matched',
        offer: {
          supplier: { name: 'Труба ПВХ Sinikon DN110', sku: 'DEMO-001' },
          unitPrice: { amount: 100_000, currency: 'RUB' },
          lineTotal: { amount: 200_000, currency: 'RUB' },
          eta: { minDays: 2, maxDays: 3 },
        },
      },
      {
        id: 2,
        requested: { name: 'Отвод DN110 45°', quantity: 1, unit: 'шт.' },
        state: 'sourcing',
      },
      {
        id: 3,
        requested: { name: 'Тройник DN160/110 45°', quantity: 4, unit: 'шт.' },
        state: 'excluded',
        reason: { code: 'not_sourced' },
      },
    ],
    invoice: {
      number: 'DEMO-853933',
      downloadUrl: '/invoice/invoice-demo.pdf',
      training: true,
      total: { amount: 200_000, currency: 'RUB' },
    },
    customer: {
      name: 'ООО «Учебный покупатель»',
      inn: '0000000000',
      kpp: '000000000',
      address: 'Учебный адрес, дом 0',
      email: 'buyer@example.com',
    },
    links: { self: '/api/v1/orders/853933' },
  };

  overrides(data);

  return {
    data,
    meta: { apiVersion: '1', demo: true, notice: 'Вымышленные учебные реквизиты.' },
  };
}

function map(response: unknown) {
  return toOrder(orderResponseSchema.parse(response));
}

describe('маппер провод → домен', () => {
  it('разворачивает конверт и переносит состояние и оплату', () => {
    const order = map(payload());

    expect(order.number).toBe('853933');
    expect(order.statusKey).toBe('needs_clarification');
    expect(order.requiresAction).toBe(true);
    expect(order.paymentStatus).toBe('unpaid');
    expect(order.notice).toBe('Вымышленные учебные реквизиты.');
  });

  it('деньги становятся целыми копейками', () => {
    const order = map(payload());

    expect(order.declaredTotals.matchedAmountKopecks).toBe(200_000);
    expect(order.items[0]).toMatchObject({ unitPriceKopecks: 100_000, lineTotalKopecks: 200_000 });
  });

  it('сумма счёта — из документа, а не пересчёт строк', () => {
    const order = map(
      payload((data) => {
        // Снимок счёта мог быть выпущен на другую сумму: UI обязан показать документ.
        data.invoice = {
          number: 'DEMO-853933',
          downloadUrl: '/invoice/invoice-demo.pdf',
          training: true,
          total: { amount: 199_900, currency: 'RUB' },
        };
      }),
    );

    expect(order.invoice?.totalKopecks).toBe(199_900);
  });

  it('сохраняет размеченное объединение позиций', () => {
    const [matched, sourcing, excluded] = map(payload()).items;

    expect(matched).toMatchObject({
      status: 'matched',
      supplierName: 'Труба ПВХ Sinikon DN110',
      supplierSku: 'DEMO-001',
      eta: { minDays: 2, maxDays: 3 },
    });
    expect(sourcing).toMatchObject({ status: 'sourcing' });
    expect(sourcing).not.toHaveProperty('unitPriceKopecks');
    expect(excluded).toMatchObject({ status: 'excluded', reasonCode: 'not_sourced' });
  });

  it('незнакомый этап не ломает разбор: ключ доезжает до UI как есть', () => {
    const order = map(
      payload((data) => {
        data.status = { key: 'brand_new_stage', requiresAction: false };
      }),
    );

    expect(order.statusKey).toBe('brand_new_stage');
  });

  it('отсутствие счёта остаётся отсутствием, а не пустым объектом', () => {
    const order = map(
      payload((data) => {
        data.invoice = null;
        data.totals = {
          matchedCount: 0,
          totalCount: 1,
          matchedAmount: { amount: 0, currency: 'RUB' },
        };
        data.items = [
          { id: 1, requested: { name: 'Труба', quantity: 1, unit: 'шт.' }, state: 'sourcing' },
        ];
      }),
    );

    expect(order.invoice).toBeNull();
  });

  it('позиции, по которым ждут решения, доезжают до UI списком', () => {
    const order = map(
      payload((data) => {
        data.status = {
          key: 'awaiting_approval',
          requiresAction: true,
          reason: { code: 'substitution_approval', itemIds: [10] },
        };
      }),
    );

    expect(order.actionItemIds).toEqual([10]);
  });

  it('без причины требования действия список пуст, а не undefined', () => {
    const order = map(
      payload((data) => {
        data.status = { key: 'proposal_ready', requiresAction: false };
      }),
    );

    expect(order.actionItemIds).toEqual([]);
  });

  it('без причины исключения подставляет безопасный код', () => {
    const order = map(
      payload((data) => {
        const items = data.items as Array<Record<string, unknown>>;
        items[2] = {
          id: 3,
          requested: { name: 'Тройник', quantity: 1, unit: 'шт.' },
          state: 'excluded',
        };
      }),
    );

    expect(order.items[2]).toMatchObject({ status: 'excluded', reasonCode: 'unknown' });
  });
});
