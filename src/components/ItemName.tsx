import type { MatchedOrderItem } from '../types/order';

/**
 * Название позиции — «что просили → что предлагаем» и артикул. Одинаково в
 * таблице на компьютере и в карточках на телефоне, чтобы вёрстки не разъезжались.
 */
export function ItemName({ item }: { item: MatchedOrderItem }) {
  return (
    <>
      <p className="font-medium leading-snug text-ink">{item.clientName}</p>
      <p className="mt-1 flex gap-1.5 text-sm leading-snug text-ink-soft">
        <span className="text-muted" aria-hidden="true">
          →
        </span>
        <span>{item.supplierName}</span>
      </p>
      <p className="mt-1 text-sm text-muted">арт. {item.supplierSku}</p>
    </>
  );
}
