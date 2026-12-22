import { describe, expect, it } from 'vitest';

import orderJson from '../../materials/order.json';
import type { Order } from '../types/order';
import { formatRub } from '../lib/money';
import { getLineTotal, getMatchedItems, getPendingItems, getTotals, isMatchedItem } from './order';

const order = orderJson as Order;

describe('итоги заявки', () => {
  const totals = getTotals(order);

  it('итог по подобранным позициям — 131 786 ₽', () => {
    expect(totals.totalKopecks).toBe(13178600);
    expect(formatRub(totals.totalKopecks)).toBe('131\u00A0786\u00A0₽');
  });

  it('совпадает с суммой, объявленной в данных заявки', () => {
    expect(totals.totalKopecks).toBe(order.totalKopecks);
  });

  it('считает позиции: 9 подобранных из 10', () => {
    expect(totals.matchedCount).toBe(9);
    expect(totals.pendingCount).toBe(1);
    expect(totals.totalCount).toBe(10);
    expect(totals.hasPending).toBe(true);
    expect(totals.matchedCount + totals.pendingCount).toBe(totals.totalCount);
  });

  it('счётчики данных не расходятся с фактическим составом позиций', () => {
    expect(order.processedCount).toBe(totals.matchedCount);
    expect(order.totalCount).toBe(totals.totalCount);
  });
});

describe('позиции', () => {
  it('каждая подобранная строка равна цене за единицу, умноженной на количество', () => {
    for (const item of getMatchedItems(order)) {
      expect(item.unitPriceKopecks).not.toBeNull();
      expect(getLineTotal(item)).toBe(item.lineTotalKopecks);
      expect(getLineTotal(item)).toBe((item.unitPriceKopecks ?? 0) * item.quantity);
    }
  });

  it('неподобранная позиция не имеет цены и не попадает в итог', () => {
    const pending = getPendingItems(order);

    expect(pending).toHaveLength(1);

    for (const item of pending) {
      expect(isMatchedItem(item)).toBe(false);
      expect(item.unitPriceKopecks).toBeNull();
      expect(item.lineTotalKopecks).toBeNull();
      expect(getLineTotal(item)).toBeNull();
    }
  });

  it('сумма итога складывается только из строк таблицы', () => {
    const fromLines = order.items.reduce((sum, item) => sum + (item.lineTotalKopecks ?? 0), 0);

    expect(fromLines).toBe(getTotals(order).totalKopecks);
  });
});
