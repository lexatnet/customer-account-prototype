import { formatRubExact } from '../lib/money';
import type { OrderItem } from '../types/order';

interface ItemCardsProps {
  items: OrderItem[];
}

/**
 * Телефонная версия списка позиций: та же информация, что в таблице,
 * но столбиком — без горизонтальной прокрутки и без мелкого текста.
 */
export function ItemCards({ items }: ItemCardsProps) {
  return (
    <ul className="divide-y divide-line/70">
      {items.map((item) => (
        <li key={item.id} className="py-3 first:pt-0 last:pb-0">
          <div className="flex gap-2">
            <span className="w-4 shrink-0 text-sm text-muted tabular-nums">{item.id}</span>
            <div className="min-w-0">
              <p className="text-sm leading-snug font-medium text-ink">{item.clientName}</p>
              {item.supplierName ? (
                <p className="mt-1 flex gap-1.5 text-sm leading-snug text-ink-soft">
                  <span className="text-muted" aria-hidden="true">
                    →
                  </span>
                  <span>{item.supplierName}</span>
                </p>
              ) : null}
              {item.supplierSku ? (
                <p className="mt-1 text-sm text-muted">арт. {item.supplierSku}</p>
              ) : null}
            </div>
          </div>

          <div className="mt-2 flex items-end justify-between gap-3 pl-6">
            <div className="text-sm text-ink-soft">
              <p className="whitespace-nowrap">
                {item.quantity} {item.unit}
              </p>
              <p className="whitespace-nowrap text-muted">
                {item.unitPriceKopecks === null
                  ? '—'
                  : `${formatRubExact(item.unitPriceKopecks)} / шт.`}
              </p>
            </div>
            <div className="text-right">
              <p className="text-sm text-muted">Сумма</p>
              <p className="text-sm font-semibold whitespace-nowrap text-ink">
                {item.lineTotalKopecks === null ? '—' : formatRubExact(item.lineTotalKopecks)}
              </p>
            </div>
          </div>

          <p className="mt-1 pl-6 text-sm text-muted">
            Отгрузка: {item.shippingEta ?? 'уточняется'}
          </p>
        </li>
      ))}
    </ul>
  );
}
