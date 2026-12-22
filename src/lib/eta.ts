import type { DeliveryEta } from '../types/order';

/**
 * Срок поставки приходит структурой, а строка собирается здесь: «2–3 дн.»
 * переводится и сравнивается, а «2-3 рабочих дня после оплаты» — нет.
 */
export function formatEta({ minDays, maxDays }: DeliveryEta): string {
  return minDays === maxDays ? `${minDays} дн.` : `${minDays}–${maxDays} дн.`;
}
