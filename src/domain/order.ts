import { pluralRu } from '../lib/plural';
import type {
  ExcludedOrderItem,
  MatchedOrderItem,
  Order,
  OrderItem,
  SourcingOrderItem,
  SubstitutionOrderItem,
} from '../types/order';
import type { OrderStageKey } from './status';

export interface OrderTotals {
  /** Сумма подобранных позиций по строкам, копейки. */
  totalKopecks: number;
  matchedCount: number;
  sourcingCount: number;
  /** Позиции с предложенной заменой: в итог не входят до согласования. */
  substitutionCount: number;
  excludedCount: number;
  totalCount: number;
  /** Есть ли позиции, по которым цена ещё не определена. */
  hasPending: boolean;
}

export function getMatchedItems(order: Order): MatchedOrderItem[] {
  return order.items.filter((item): item is MatchedOrderItem => item.status === 'matched');
}

export function getSourcingItems(order: Order): SourcingOrderItem[] {
  return order.items.filter((item): item is SourcingOrderItem => item.status === 'sourcing');
}

export function getSubstitutionItems(order: Order): SubstitutionOrderItem[] {
  return order.items.filter(
    (item): item is SubstitutionOrderItem => item.status === 'substitution',
  );
}

export function getExcludedItems(order: Order): ExcludedOrderItem[] {
  return order.items.filter((item): item is ExcludedOrderItem => item.status === 'excluded');
}

/**
 * Итог считается по строкам, а не берётся из ответа сервера: интерфейс
 * показывает ровно то, что видно в таблице. Заявленный итог сверяется
 * отдельно (`collectOrderProblems`) — расхождение это дефект, а не «другая правда».
 */
export function getTotals(order: Order): OrderTotals {
  const matched = getMatchedItems(order);
  const sourcing = getSourcingItems(order);
  const substitution = getSubstitutionItems(order);
  const excluded = getExcludedItems(order);

  return {
    totalKopecks: matched.reduce((sum, item) => sum + item.lineTotalKopecks, 0),
    matchedCount: matched.length,
    sourcingCount: sourcing.length,
    substitutionCount: substitution.length,
    excludedCount: excluded.length,
    totalCount: order.items.length,
    hasPending: sourcing.length > 0,
  };
}

/**
 * «9 из 10 позиций» — родительный падеж после «из», одна формулировка на все
 * подписи состава. Своя копия склонения в компоненте разошлась бы с остальными.
 */
export function formatMatchedOfTotal(matched: number, total: number): string {
  return `${matched} из ${total} ${pluralRu(total, 'позиции', 'позиций', 'позиций')}`;
}

/**
 * Подпись над суммой. У отменённой заявки это не «итог»: счёт не выставлялся,
 * сумма показывается справочно. У полученной заявки суммы ещё нет.
 */
export function getTotalCaption(totals: OrderTotals, stage: OrderStageKey | null): string {
  if (stage === 'cancelled') {
    return `Сумма по ${formatMatchedOfTotal(totals.matchedCount, totals.totalCount)}, справочно`;
  }

  if (stage === 'received') {
    return 'Сумма пока не сформирована';
  }

  return `Итого по ${formatMatchedOfTotal(totals.matchedCount, totals.totalCount)}`;
}

/**
 * Числовое значение для вывода рядом с подписью суммы. У полученной заявки
 * суммы ещё нет: null означает «вывести пустую величину», а не «0 ₽»,
 * который читается как честный ноль.
 */
export function getDisplayedTotalKopecks(
  totals: OrderTotals,
  stage: OrderStageKey | null,
): number | null {
  if (stage === 'received') {
    return null;
  }

  return totals.totalKopecks;
}

/** Короткая подпись позиции: «Тройник DN160/110 45°, 4 шт.». */
export function describeItem(item: OrderItem): string {
  return `${item.clientName}, ${item.quantity} ${item.unit}`;
}
