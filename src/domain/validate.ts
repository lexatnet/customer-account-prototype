import type { Order, OrderItem } from '../types/order';

/**
 * Проверка связности заявки. Сервер отдаёт итоги, состав и счёт отдельно, и
 * расхождение между ними — дефект данных. Функция возвращает список проблем,
 * а решение за вызывающим: граница API (`orderApi`) отклоняет такой ответ как
 * `invalid_response`, тесты и генератор моков бросают через `assertOrderIntegrity`.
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

  if (
    order.invoice !== null &&
    order.invoice.totalKopecks !== order.declaredTotals.matchedAmountKopecks
  ) {
    problems.push(
      `сумма счёта ${order.invoice.totalKopecks} не сходится с итогом ${order.declaredTotals.matchedAmountKopecks}`,
    );
  }

  return problems;
}

function collectItemProblems(item: OrderItem): string[] {
  // Количество и срок поставки уже гарантированы zod-схемой контракта
  // (contract.ts): quantity > 0 и maxDays >= minDays проверяются на границе.
  // Здесь остаётся только то, что схема проверить не может.
  if (item.status !== 'matched') {
    return [];
  }

  const problems: string[] = [];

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
