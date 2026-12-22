import { describe, expect, it } from 'vitest';

import { assertOrderIntegrity, collectOrderProblems } from './validate';
import type { Order, MatchedOrderItem } from '../types/order';

function makeOrder(): Order {
  return {
    number: '853933',
    statusKey: 'proposal_ready',
    requiresAction: true,
    actionItemIds: [],
    paymentStatus: 'unpaid',
    items: [
      {
        id: 1,
        clientName: 'Труба ПНД Ду110',
        quantity: 2,
        unit: 'шт.',
        status: 'matched',
        supplierName: 'Труба ПВХ Sinikon DN110',
        supplierSku: 'DEMO-001',
        unitPriceKopecks: 100_000,
        lineTotalKopecks: 200_000,
        eta: { minDays: 2, maxDays: 3 },
      },
      { id: 2, clientName: 'Отвод DN110 45°', quantity: 1, unit: 'шт.', status: 'sourcing' },
    ],
    declaredTotals: { matchedCount: 1, totalCount: 2, matchedAmountKopecks: 200_000 },
    payer: {
      name: 'ООО «Учебный покупатель»',
      inn: '0000000000',
      kpp: '000000000',
      address: 'Учебный адрес, дом 0',
      email: 'buyer@example.com',
    },
    invoice: { number: 'DEMO-853933', downloadUrl: '/invoice/invoice-demo.pdf', training: true },
    notice: 'Вымышленные учебные реквизиты.',
  };
}

function firstMatched(order: Order): MatchedOrderItem {
  const item = order.items[0];

  if (item?.status !== 'matched') {
    throw new Error('в фикстуре первая позиция должна быть подобранной');
  }

  return item;
}

describe('связность заявки', () => {
  it('корректная заявка не даёт проблем', () => {
    expect(collectOrderProblems(makeOrder())).toEqual([]);
  });

  it('ловит расхождение суммы строк с итогом сервера', () => {
    const order = makeOrder();
    order.declaredTotals.matchedAmountKopecks = 999;

    expect(collectOrderProblems(order).join('\n')).toMatch(/не сходится с итогом/);
  });

  it('ловит расхождение количества подобранных позиций', () => {
    const order = makeOrder();
    order.declaredTotals.matchedCount = 2;

    expect(collectOrderProblems(order).join('\n')).toMatch(/а сервер заявил 2/);
  });

  it('ловит расхождение общего числа позиций', () => {
    const order = makeOrder();
    order.declaredTotals.totalCount = 5;

    expect(collectOrderProblems(order).join('\n')).toMatch(/в ответе 2 позиций/);
  });

  it('ловит сумму строки, не равную цене на количество', () => {
    const order = makeOrder();
    firstMatched(order).lineTotalKopecks = 1;

    expect(collectOrderProblems(order).join('\n')).toMatch(/сумма строки не равна/);
  });

  it('ловит перевёрнутый срок поставки', () => {
    const order = makeOrder();
    firstMatched(order).eta = { minDays: 5, maxDays: 2 };

    expect(collectOrderProblems(order).join('\n')).toMatch(/срок поставки/);
  });

  it('ловит неположительное количество', () => {
    const order = makeOrder();
    const item = order.items[1];

    if (item) {
      item.quantity = 0;
    }

    expect(collectOrderProblems(order).join('\n')).toMatch(/количество должно быть положительным/);
  });

  it('ловит повторяющиеся номера позиций', () => {
    const order = makeOrder();
    const item = order.items[1];

    if (item) {
      item.id = 1;
    }

    expect(collectOrderProblems(order).join('\n')).toMatch(/повторяются номера позиций/);
  });

  it('бросающая версия называет номер заявки', () => {
    const order = makeOrder();
    order.declaredTotals.totalCount = 5;

    expect(() => assertOrderIntegrity(order)).toThrow(/853933/);
  });
});
