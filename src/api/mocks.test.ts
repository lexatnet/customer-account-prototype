import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { orderResponseSchema, type OrderResponse } from './contract';
import { DEFAULT_DEMO_STATE, DEMO_STATE_KEYS, demoOrderPath, type DemoStateKey } from './demo';

/**
 * Моки — не отдельная правда: их проверяет та же схема, что и настоящий ответ
 * сервера. Файлы генерируются `scripts/mock-api.mjs` из materials/order.json
 * на `predev`/`prebuild`, здесь же ловится расхождение генератора и контракта.
 */
/** Путь в demoOrderPath относительный, от корня `public` — как его увидит браузер. */
const PUBLIC_DIR = join(process.cwd(), 'public');
const ORDER_NUMBER = '853933';

function readMock(state: DemoStateKey): OrderResponse {
  const raw = readFileSync(join(PUBLIC_DIR, demoOrderPath(ORDER_NUMBER, state)), 'utf8');

  return orderResponseSchema.parse(JSON.parse(raw));
}

function tenthItemState(response: OrderResponse): string {
  return response.data.items.find((item) => item.id === 10)?.state ?? 'нет позиции';
}

describe('мок-ответы API v1', () => {
  it('все состояния демо имеют файл-ответ и проходят схему', () => {
    const states = DEMO_STATE_KEYS.map((state) => [state, readMock(state)] as const);

    expect(states).toHaveLength(9);
    for (const [state, response] of states) {
      const expectedStatus = state === 'proposal_ready_declined' ? 'proposal_ready' : state;

      expect(response.data.status.key).toBe(expectedStatus);
      expect(response.data.number).toBe(ORDER_NUMBER);
    }
  });

  it('базовое состояние из брифа: 9 из 10 позиций и 131 786 ₽', () => {
    const { totals, items } = readMock(DEFAULT_DEMO_STATE).data;
    const lineSum = items
      .filter((item) => item.state === 'matched')
      .reduce((sum, item) => sum + item.offer.lineTotal.amount, 0);

    expect(totals).toEqual({
      matchedCount: 9,
      totalCount: 10,
      matchedAmount: { amount: 13_178_600, currency: 'RUB' },
    });
    expect(lineSum).toBe(totals.matchedAmount.amount);
  });

  it('десятая позиция в каждом состоянии — своя', () => {
    const matrix = DEMO_STATE_KEYS.map((state) => [state, tenthItemState(readMock(state))]);

    expect(matrix).toEqual([
      ['received', 'sourcing'],
      ['sourcing', 'sourcing'],
      ['awaiting_approval', 'substitution'],
      ['proposal_ready', 'excluded'],
      ['proposal_ready_approved', 'matched'],
      ['paid_preparing', 'excluded'],
      ['shipped', 'excluded'],
      ['cancelled', 'sourcing'],
      ['proposal_ready_declined', 'excluded'],
    ]);
  });

  it('состав, сумма и счёт согласованы с этапом', () => {
    const matrix = DEMO_STATE_KEYS.map((state) => {
      const { data } = readMock(state);

      return [
        state,
        data.totals.matchedCount,
        data.totals.matchedAmount.amount,
        data.invoice?.number ?? null,
      ];
    });

    // Подбор идёт по порядку: суммы — накопленные по первым N позициям задания.
    expect(matrix).toEqual([
      ['received', 0, 0, null],
      ['sourcing', 9, 13_178_600, null],
      ['awaiting_approval', 9, 13_178_600, null],
      ['proposal_ready', 9, 13_178_600, 'DEMO-853933'],
      ['proposal_ready_approved', 10, 14_898_600, 'DEMO-853933-2'],
      ['paid_preparing', 9, 13_178_600, 'DEMO-853933'],
      ['shipped', 9, 13_178_600, 'DEMO-853933'],
      ['cancelled', 3, 5_018_400, null],
      ['proposal_ready_declined', 9, 13_178_600, 'DEMO-853933'],
    ]);
  });

  it('на согласовании приходит замена с ценой и сроком, счёта ещё нет', () => {
    const { data } = readMock('awaiting_approval');
    const substitution = data.items.find((item) => item.state === 'substitution');

    expect(substitution).toMatchObject({
      id: 10,
      reason: { code: 'not_exact_match' },
      offer: {
        supplier: { sku: 'DEMO-010' },
        unitPrice: { amount: 430_000, currency: 'RUB' },
        lineTotal: { amount: 1_720_000, currency: 'RUB' },
        eta: { minDays: 3, maxDays: 5 },
      },
    });
    expect(data.status.reason).toEqual({ code: 'substitution_approval', itemIds: [10] });
    expect(data.invoice).toBeNull();
  });

  it('замена не входит в итог, пока её не согласовали', () => {
    const awaiting = readMock('awaiting_approval').data;

    expect(awaiting.totals.matchedCount).toBe(9);
    expect(awaiting.totals.matchedAmount.amount).toBe(13_178_600);
  });

  it('оплата и требование действия согласованы с состоянием', () => {
    const paid = DEMO_STATE_KEYS.filter((state) => readMock(state).data.payment.status === 'paid');
    const action = DEMO_STATE_KEYS.filter((state) => readMock(state).data.status.requiresAction);

    expect(paid).toEqual(['paid_preparing', 'shipped']);
    expect(action).toEqual([
      'awaiting_approval',
      'proposal_ready',
      'proposal_ready_approved',
      'proposal_ready_declined',
    ]);
  });

  it('причины исключения различают ненайденный аналог и отказ покупателя', () => {
    const reasonOfTenth = (state: DemoStateKey): string | undefined => {
      const item = readMock(state).data.items.find((candidate) => candidate.id === 10);

      return item?.state === 'excluded' ? item.reason?.code : undefined;
    };

    expect(reasonOfTenth('proposal_ready')).toBe('not_sourced');
    expect(reasonOfTenth('proposal_ready_declined')).toBe('substitution_declined');
  });

  it('позиция без предложения остаётся только там, где счёта нет', () => {
    const withSourcing = DEMO_STATE_KEYS.filter((state) =>
      readMock(state).data.items.some((item) => item.state === 'sourcing'),
    );

    // Счёт — документ с финальным составом: «ещё подбираем» и «счёт выставлен»
    // одновременно означают, что покупатель платит за меняющийся заказ.
    expect(withSourcing).toEqual(['received', 'sourcing', 'cancelled']);
  });

  it('в состояниях со счётом состав финальный: подобран или исключён', () => {
    const invoiced = DEMO_STATE_KEYS.filter((state) => readMock(state).data.invoice !== null);

    for (const state of invoiced) {
      const states = readMock(state).data.items.map((item) => item.state);

      expect(states.every((item) => item === 'matched' || item === 'excluded')).toBe(true);
    }
  });

  it('на «Заявка получена» ни у одной позиции нет артикула и цены', () => {
    const items = readMock('received').data.items;

    expect(items).toHaveLength(10);
    expect(items.every((item) => item.state === 'sourcing')).toBe(true);
    expect(items.some((item) => 'offer' in item)).toBe(false);
  });

  it('сроки поставки приходят структурой, а не строкой', () => {
    const first = readMock(DEFAULT_DEMO_STATE).data.items[0];

    expect(first?.state === 'matched' ? first.offer.eta : null).toEqual({ minDays: 2, maxDays: 3 });
  });
});
