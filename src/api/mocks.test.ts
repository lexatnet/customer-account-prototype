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

    expect(states).toHaveLength(12);
    for (const [state, response] of states) {
      const expectedStatus =
        state === 'awaiting_approval_mixed'
          ? 'awaiting_approval'
          : state === 'proposal_ready_declined' ||
              state === 'proposal_ready_mixed_approved' ||
              state === 'proposal_ready_mixed_declined'
            ? 'proposal_ready'
            : state;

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
      ['awaiting_approval_mixed', 'substitution'],
      ['proposal_ready', 'excluded'],
      ['proposal_ready_approved', 'matched'],
      ['proposal_ready_mixed_approved', 'matched'],
      ['proposal_ready_mixed_declined', 'excluded'],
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
      ['awaiting_approval_mixed', 8, 11_454_400, null],
      ['proposal_ready', 9, 13_178_600, 'DEMO-853933'],
      ['proposal_ready_approved', 10, 14_898_600, 'DEMO-853933-2'],
      ['proposal_ready_mixed_approved', 9, 13_174_400, 'DEMO-853933-3'],
      ['proposal_ready_mixed_declined', 8, 11_454_400, 'DEMO-853933-4'],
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
      'awaiting_approval_mixed',
      'proposal_ready',
      'proposal_ready_approved',
      'proposal_ready_mixed_approved',
      'proposal_ready_mixed_declined',
      'proposal_ready_declined',
    ]);
  });

  it('смешанное согласование: исключённая до решения позиция и замена рядом', () => {
    const { data } = readMock('awaiting_approval_mixed');
    const ninth = data.items.find((item) => item.id === 9);
    const tenth = data.items.find((item) => item.id === 10);

    expect(ninth).toMatchObject({ state: 'excluded', reason: { code: 'not_sourced' } });
    expect(tenth).toMatchObject({ state: 'substitution', reason: { code: 'not_exact_match' } });
    expect(data.totals).toMatchObject({ matchedCount: 8, matchedAmount: { amount: 11_454_400 } });
    expect(data.invoice).toBeNull();
    expect(data.status.reason).toEqual({ code: 'substitution_approval', itemIds: [10] });
  });

  it('смешанные исходы ведут на свои счета с точной суммой строк', () => {
    const approved = readMock('proposal_ready_mixed_approved').data;
    const declined = readMock('proposal_ready_mixed_declined').data;

    expect(approved.totals.matchedAmount.amount).toBe(13_174_400);
    expect(approved.invoice?.number).toBe('DEMO-853933-3');
    expect(approved.items.find((item) => item.id === 9)).toMatchObject({
      state: 'excluded',
      reason: { code: 'not_sourced' },
    });
    expect(approved.items.find((item) => item.id === 10)).toMatchObject({
      state: 'matched',
      offer: { supplier: { sku: 'DEMO-010' } },
    });

    expect(declined.totals.matchedAmount.amount).toBe(11_454_400);
    expect(declined.invoice?.number).toBe('DEMO-853933-4');
    expect(declined.items.filter((item) => item.state === 'excluded')).toHaveLength(2);
    expect(declined.items.find((item) => item.id === 10)).toMatchObject({
      state: 'excluded',
      reason: { code: 'substitution_declined' },
    });
  });

  it('причины исключения различают ненайденный аналог и отказ покупателя', () => {
    const reasonOfTenth = (state: DemoStateKey): string | undefined => {
      const item = readMock(state).data.items.find((candidate) => candidate.id === 10);

      return item?.state === 'excluded' ? item.reason?.code : undefined;
    };
    const reasonOfNinth = (state: DemoStateKey): string | undefined => {
      const item = readMock(state).data.items.find((candidate) => candidate.id === 9);

      return item?.state === 'excluded' ? item.reason?.code : undefined;
    };

    expect(reasonOfTenth('proposal_ready')).toBe('not_sourced');
    expect(reasonOfTenth('proposal_ready_declined')).toBe('substitution_declined');
    expect(reasonOfTenth('proposal_ready_mixed_declined')).toBe('substitution_declined');
    expect(reasonOfNinth('proposal_ready')).toBeUndefined();
    expect(reasonOfNinth('awaiting_approval_mixed')).toBe('not_sourced');
    expect(reasonOfNinth('proposal_ready_mixed_approved')).toBe('not_sourced');
    expect(reasonOfNinth('proposal_ready_mixed_declined')).toBe('not_sourced');
  });

  it('позиция без предложения остаётся только там, где счёта нет', () => {
    const withSourcing = DEMO_STATE_KEYS.filter((state) =>
      readMock(state).data.items.some((item) => item.state === 'sourcing'),
    );

    // Счёт — документ с финальным составом: «ещё подбираем» и «счёт выставлен»
    // одновременно означают, что покупатель платит за меняющийся заказ.
    expect(withSourcing).toEqual(['received', 'sourcing', 'cancelled']);
  });

  it('в состояниях со счётом состав финальный: подобран или исключён', async () => {
    const invoiced = DEMO_STATE_KEYS.filter((state) => readMock(state).data.invoice !== null);

    for (const state of invoiced) {
      const states = readMock(state).data.items.map((item) => item.state);

      expect(states.every((item) => item === 'matched' || item === 'excluded')).toBe(true);
    }
  });

  it('сумма счёта совпадает с итогом заявки', () => {
    for (const state of DEMO_STATE_KEYS) {
      const { data } = readMock(state);

      if (data.invoice === null) {
        continue;
      }

      expect(data.invoice.total.amount).toBe(data.totals.matchedAmount.amount);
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
