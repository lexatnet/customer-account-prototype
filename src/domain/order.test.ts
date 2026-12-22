import { describe, expect, it } from 'vitest';

import {
  describeItem,
  formatMatchedOfTotal,
  getExcludedItems,
  getMatchedItems,
  getSourcingItems,
  getTotalCaption,
  getTotals,
} from './order';
import type { Order } from '../types/order';

function makeOrder(overrides: Partial<Order> = {}): Order {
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
      {
        id: 3,
        clientName: 'Тройник DN160/110 45°',
        quantity: 4,
        unit: 'шт.',
        status: 'excluded',
        reasonCode: 'not_sourced',
      },
    ],
    declaredTotals: { matchedCount: 1, totalCount: 3, matchedAmountKopecks: 200_000 },
    payer: {
      name: 'ООО «Учебный покупатель»',
      inn: '0000000000',
      kpp: '000000000',
      address: 'Учебный адрес, дом 0',
      email: 'buyer@example.com',
    },
    invoice: {
      number: 'DEMO-853933',
      downloadUrl: '/invoice/invoice-demo.pdf',
      training: true,
      totalKopecks: 13_178_600,
    },
    notice: 'Вымышленные учебные реквизиты.',
    ...overrides,
  };
}

describe('позиции заявки', () => {
  it('разделяет подобранные, подбираемые и исключённые', () => {
    const order = makeOrder();

    expect(getMatchedItems(order).map((item) => item.id)).toEqual([1]);
    expect(getSourcingItems(order).map((item) => item.id)).toEqual([2]);
    expect(getExcludedItems(order).map((item) => item.id)).toEqual([3]);
  });

  it('у подобранной позиции цена и срок есть всегда — это гарантия типа', () => {
    const [matched] = getMatchedItems(makeOrder());

    expect(matched?.unitPriceKopecks).toBe(100_000);
    expect(matched?.eta).toEqual({ minDays: 2, maxDays: 3 });
  });

  it('у подбираемой и исключённой позиции нет цены', () => {
    const order = makeOrder();
    const sourcing = getSourcingItems(order)[0];
    const excluded = getExcludedItems(order)[0];

    expect(sourcing).not.toHaveProperty('unitPriceKopecks');
    expect(excluded).not.toHaveProperty('unitPriceKopecks');
  });
});

describe('итоги', () => {
  it('считаются по строкам, а не берутся из ответа', () => {
    const totals = getTotals(makeOrder());

    expect(totals).toEqual({
      totalKopecks: 200_000,
      matchedCount: 1,
      sourcingCount: 1,
      substitutionCount: 0,
      excludedCount: 1,
      totalCount: 3,
      hasPending: true,
    });
  });

  it('несколько замен не входят в итог, пока их не согласовали', () => {
    const first = makeOrder().items[0];

    if (!first) {
      throw new Error('в тестовой заявке нет позиций');
    }

    const substitutions: Order['items'] = [
      {
        id: 2,
        clientName: 'Отвод DN110 45°',
        quantity: 1,
        unit: 'шт.',
        status: 'substitution',
        supplierName: 'Отвод ПВХ DN110 45°',
        supplierSku: 'DEMO-202',
        unitPriceKopecks: 50_000,
        lineTotalKopecks: 50_000,
        eta: { minDays: 2, maxDays: 3 },
        reasonCode: 'not_exact_match',
      },
      {
        id: 3,
        clientName: 'Муфта DN110',
        quantity: 2,
        unit: 'шт.',
        status: 'substitution',
        supplierName: 'Муфта ПВХ DN110',
        supplierSku: 'DEMO-203',
        unitPriceKopecks: 30_000,
        lineTotalKopecks: 60_000,
        eta: { minDays: 3, maxDays: 5 },
        reasonCode: 'not_exact_match',
      },
    ];
    const totals = getTotals(makeOrder({ items: [first, ...substitutions] }));

    expect(totals.substitutionCount).toBe(2);
    expect(totals.matchedCount).toBe(1);
    expect(totals.totalKopecks).toBe(200_000);
  });

  it('пустая заявка даёт нулевой итог', () => {
    const totals = getTotals(makeOrder({ items: [] }));

    expect(totals.totalKopecks).toBe(0);
    expect(totals.hasPending).toBe(false);
  });
});

describe('подпись позиции', () => {
  it('склеивает название и количество', () => {
    const [item] = makeOrder().items;

    expect(item ? describeItem(item) : '').toBe('Труба ПНД Ду110, 2 шт.');
  });
});

describe('formatMatchedOfTotal', () => {
  it('склоняет «позиций» после «из»', () => {
    expect(formatMatchedOfTotal(9, 10)).toBe('9 из 10 позиций');
    expect(formatMatchedOfTotal(1, 1)).toBe('1 из 1 позиции');
    expect(formatMatchedOfTotal(2, 3)).toBe('2 из 3 позиций');
    expect(formatMatchedOfTotal(4, 21)).toBe('4 из 21 позиции');
  });
});

describe('подпись суммы', () => {
  const totals = getTotals(makeOrder());

  it('для обычной стадии — «итого по N из M позиций»', () => {
    expect(getTotalCaption(totals, 'proposal_ready')).toBe('Итого по 1 из 3 позиций');
  });

  it('для отменённой — справочная сумма, а не итог', () => {
    expect(getTotalCaption(totals, 'cancelled')).toBe('Сумма по 1 из 3 позиций, справочно');
  });

  it('для полученной — сумма ещё не сформирована', () => {
    expect(getTotalCaption(totals, 'received')).toBe('Сумма пока не сформирована');
  });

  it('склоняет «позиций» после «из»', () => {
    const first = makeOrder().items[0];

    if (!first) {
      throw new Error('в тестовой заявке нет позиций');
    }

    const one = getTotals(makeOrder({ items: [first] }));

    expect(getTotalCaption(one, 'sourcing')).toBe('Итого по 1 из 1 позиции');
  });
});
