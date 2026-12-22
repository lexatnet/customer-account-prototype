import type { Order, OrderItem } from '../types/order';

/**
 * Проверка связности заявки. Сервер отдаёт итоги и состав отдельно, и
 * расхождение между ними — дефект данных, который лучше увидеть в консоли,
 * чем в жалобе покупателя. Страницу из-за этого не ломаем: функции возвращают
 * список проблем, решение — за вызывающим кодом.
 */
export function collectOrderProblems(order: Order): string[] {
  const problems: string[] = [];
  const matched = order.items.filter((item) => item.status === 'matched');
  const lineSum = matched.reduce((sum, item) => sum + item.lineTotalKopecks, 0);

  for (const item of order.items) {
    problems.push(...collectItemProblems(item));
  }

  const ids = order.items.map((item) => item.id);

  if (new Set(ids).size !== ids.length) {
    problems.push('в ответе повторяются номера позиций');
  }

  if (lineSum !== order.declaredTotals.matchedAmountKopecks) {
    problems.push(
      `сумма подобранных позиций ${lineSum} не сходится с итогом ${order.declaredTotals.matchedAmountKopecks}`,
    );
  }

  if (matched.length !== order.declaredTotals.matchedCount) {
    problems.push(
      `подобрано ${matched.length} позиций, а сервер заявил ${order.declaredTotals.matchedCount}`,
    );
  }

  if (order.items.length !== order.declaredTotals.totalCount) {
    problems.push(
      `в ответе ${order.items.length} позиций, а сервер заявил ${order.declaredTotals.totalCount}`,
    );
  }

  return problems;
}

function collectItemProblems(item: OrderItem): string[] {
  if (item.quantity <= 0) {
    return [`позиция ${item.id}: количество должно быть положительным`];
  }

  if (item.status !== 'matched') {
    return [];
  }

  const problems: string[] = [];

  if (item.eta.maxDays < item.eta.minDays) {
    problems.push(`позиция ${item.id}: срок поставки заканчивается раньше, чем начинается`);
  }

  if (item.lineTotalKopecks !== item.unitPriceKopecks * item.quantity) {
    problems.push(`позиция ${item.id}: сумма строки не равна цене, умноженной на количество`);
  }

  return problems;
}

/** Бросающая версия — для тестов и мест, где дефект данных должен остановить работу. */
export function assertOrderIntegrity(order: Order): void {
  const problems = collectOrderProblems(order);

  if (problems.length > 0) {
    throw new Error(`Заявка ${order.number}: ${problems.join('; ')}`);
  }
}
