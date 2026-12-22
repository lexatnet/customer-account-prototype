import type { Order, OrderItem } from '../types/order';

export interface OrderTotals {
  /** Сумма подобранных позиций, копейки. */
  totalKopecks: number;
  matchedCount: number;
  pendingCount: number;
  totalCount: number;
  /** Есть ли позиции, по которым цена ещё не определена. */
  hasPending: boolean;
}

/** Позиция попала в предложение: подобран товар и посчитана сумма строки. */
export function isMatchedItem(item: OrderItem): boolean {
  return item.status === 'matched' && item.lineTotalKopecks !== null;
}

export function getMatchedItems(order: Order): OrderItem[] {
  return order.items.filter(isMatchedItem);
}

export function getPendingItems(order: Order): OrderItem[] {
  return order.items.filter((item) => item.status === 'pending');
}

export function getLineTotal(item: OrderItem): number | null {
  if (!isMatchedItem(item) || item.unitPriceKopecks === null) {
    return null;
  }

  return item.unitPriceKopecks * item.quantity;
}

/**
 * Итог считается по позициям, а не берётся из поля totalKopecks:
 * так интерфейс показывает ровно то, что видно в строках.
 */
export function getTotals(order: Order): OrderTotals {
  const matched = getMatchedItems(order);
  const pending = getPendingItems(order);

  return {
    totalKopecks: matched.reduce((sum, item) => sum + (item.lineTotalKopecks ?? 0), 0),
    matchedCount: matched.length,
    pendingCount: pending.length,
    totalCount: order.items.length,
    hasPending: pending.length > 0,
  };
}
