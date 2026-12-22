import { describe, expect, it } from 'vitest';

import orderJson from '../../materials/order.json';
import type { Order } from '../types/order';
import { assertOrderIntegrity, collectOrderProblems } from './validate';

const order = orderJson as Order;

function cloneOrder(): Order {
  return structuredClone(order);
}

describe('проверка данных заявки', () => {
  it('данные из задания проходят проверку без замечаний', () => {
    expect(collectOrderProblems(order)).toEqual([]);
    expect(() => assertOrderIntegrity(order)).not.toThrow();
  });

  it('ловит расхождение итога с суммой строк', () => {
    const broken = cloneOrder();
    broken.totalKopecks += 1;

    expect(collectOrderProblems(broken).join(' ')).toContain('а в заявке итог');
    expect(() => assertOrderIntegrity(broken)).toThrow(/не сходятся/);
  });

  it('ловит ошибку в сумме строки', () => {
    const broken = cloneOrder();
    const first = broken.items[0];

    if (!first) throw new Error('в данных нет первой позиции');
    first.lineTotalKopecks = 1;

    expect(collectOrderProblems(broken).join(' ')).toContain('сумма строки');
  });

  it('ловит цену у неподобранной позиции', () => {
    const broken = cloneOrder();
    const pending = broken.items.find((item) => item.status === 'pending');

    if (!pending) throw new Error('в данных нет неподобранной позиции');
    pending.unitPriceKopecks = 100;

    expect(collectOrderProblems(broken).join(' ')).toContain('не должно быть цены');
  });

  it('ловит расхождение счётчиков и повторы id', () => {
    const broken = cloneOrder();
    broken.processedCount = 8;
    const duplicate = broken.items[0];

    if (!duplicate) throw new Error('в данных нет первой позиции');
    broken.items.push({ ...duplicate });

    const problems = collectOrderProblems(broken).join(' ');

    expect(problems).toContain('повторяющийся id');
    expect(problems).toContain('подобрано 10');
  });
});
