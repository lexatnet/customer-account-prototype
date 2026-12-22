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

describe('мок-ответы API v1', () => {
  it('все состояния демо имеют файл-ответ и проходят схему', () => {
    const states = DEMO_STATE_KEYS.map((state) => [state, readMock(state)] as const);

    expect(states).toHaveLength(7);
    for (const [state, response] of states) {
      expect(response.data.status.key).toBe(state);
      expect(response.data.number).toBe(ORDER_NUMBER);
    }
  });

  it('суммы сходятся с данными задания: 9 из 10 позиций, 131 786 ₽', () => {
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

  it('неподобранная позиция приходит без предложения и без цены', () => {
    const pending = readMock(DEFAULT_DEMO_STATE).data.items.find((item) => item.id === 10);

    expect(pending).toMatchObject({ state: 'sourcing' });
    expect(pending).not.toHaveProperty('offer');
  });

  it('оплата и требование действия согласованы с состоянием', () => {
    const paid = DEMO_STATE_KEYS.filter((state) => readMock(state).data.payment.status === 'paid');
    const action = DEMO_STATE_KEYS.filter((state) => readMock(state).data.status.requiresAction);

    expect(paid).toEqual(['paid_preparing', 'shipped']);
    expect(action).toEqual(['proposal_ready', 'needs_clarification']);
  });

  it('у уточнения в причине — те позиции, которых ждёт покупатель', () => {
    const reason = readMock('needs_clarification').data.status.reason;

    expect(reason).toEqual({ code: 'item_clarification', itemIds: [10] });
  });

  it('сроки поставки приходят структурой, а не строкой', () => {
    const first = readMock(DEFAULT_DEMO_STATE).data.items[0];

    expect(first?.state === 'matched' ? first.offer.eta : null).toEqual({ minDays: 2, maxDays: 3 });
  });

  it('состав позиций и счёт согласованы с этапом', () => {
    const matrix = DEMO_STATE_KEYS.map((state) => {
      const { data } = readMock(state);

      return [
        state,
        data.totals.matchedCount,
        data.totals.matchedAmount.amount,
        data.invoice !== null,
      ];
    });

    // Подбор идёт по порядку: суммы — накопленные по первым N позициям данных задания.
    expect(matrix).toEqual([
      ['received', 0, 0, false],
      ['sourcing', 5, 6_061_400, false],
      ['proposal_ready', 9, 13_178_600, true],
      ['paid_preparing', 9, 13_178_600, true],
      ['shipped', 9, 13_178_600, true],
      ['needs_clarification', 9, 13_178_600, true],
      ['cancelled', 3, 5_018_400, false],
    ]);
  });

  it('в отгруженном заказе неподобранная позиция помечена как исключённая', () => {
    const { items } = readMock('shipped').data;
    const excluded = items.filter((item) => item.state === 'excluded');

    expect(excluded).toHaveLength(1);
    expect(excluded[0]).toMatchObject({ id: 10, reason: { code: 'not_sourced' } });
    expect(excluded[0]).not.toHaveProperty('offer');
  });

  it('исключённая позиция бывает только там, где заказ уже отгружен', () => {
    const states = DEMO_STATE_KEYS.filter((state) =>
      readMock(state).data.items.some((item) => item.state === 'excluded'),
    );

    expect(states).toEqual(['shipped']);
  });

  it('на «Заявка получена» ни у одной позиции нет артикула и цены', () => {
    const items = readMock('received').data.items;

    expect(items).toHaveLength(10);
    expect(items.every((item) => item.state === 'sourcing')).toBe(true);
    expect(items.some((item) => 'offer' in item)).toBe(false);
  });
});
