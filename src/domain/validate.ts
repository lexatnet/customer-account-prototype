import type { Order } from '../types/order';

/**
 * Проверка целостности данных заявки на входе. Прототип без бэкенда:
 * если мок-данные разойдутся с итогом, лучше упасть с внятным сообщением,
 * чем показать покупателю неверную сумму.
 */
export function collectOrderProblems(order: Order): string[] {
  const problems: string[] = [];
  const ids = new Set<number>();
  let matchedCount = 0;
  let sumKopecks = 0;

  for (const item of order.items) {
    if (ids.has(item.id)) {
      problems.push(`позиция ${item.id}: повторяющийся id`);
    }
    ids.add(item.id);

    if (item.status === 'matched') {
      matchedCount += 1;

      if (item.unitPriceKopecks === null || item.lineTotalKopecks === null) {
        problems.push(`позиция ${item.id}: подобранной позиции нужна цена и сумма`);
        continue;
      }

      if (item.unitPriceKopecks * item.quantity !== item.lineTotalKopecks) {
        problems.push(
          `позиция ${item.id}: цена × количество = ${item.unitPriceKopecks * item.quantity}, а сумма строки ${item.lineTotalKopecks}`,
        );
      }

      if (!item.supplierName) {
        problems.push(`позиция ${item.id}: у подобранной позиции нет предложения поставщика`);
      }

      sumKopecks += item.lineTotalKopecks;
    }

    if (item.status === 'pending') {
      if (
        item.unitPriceKopecks !== null ||
        item.lineTotalKopecks !== null ||
        item.supplierName !== null
      ) {
        problems.push(`позиция ${item.id}: у неподобранной позиции не должно быть цены`);
      }
    }
  }

  if (order.items.length !== order.totalCount) {
    problems.push(`позиций ${order.items.length}, а в заявке заявлено ${order.totalCount}`);
  }

  if (matchedCount !== order.processedCount) {
    problems.push(`подобрано ${matchedCount}, а заявлено обработано ${order.processedCount}`);
  }

  if (sumKopecks !== order.totalKopecks) {
    problems.push(`сумма строк ${sumKopecks}, а в заявке итог ${order.totalKopecks}`);
  }

  return problems;
}

export function assertOrderIntegrity(order: Order): void {
  const problems = collectOrderProblems(order);

  if (problems.length > 0) {
    throw new Error(`Данные заявки не сходятся:\n- ${problems.join('\n- ')}`);
  }
}
