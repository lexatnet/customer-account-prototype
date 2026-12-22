import type { SourcingOrderItem } from '../types/order';

interface PendingItemsProps {
  items: SourcingOrderItem[];
  /** Позиции, по которым сервер ждёт решения покупателя. */
  waitingIds: number[];
}

/**
 * Позиции, по которым ещё нет предложения. Отдельный блок нужен, чтобы
 * отсутствие цены не читалось ни как бесплатный товар, ни как ошибка.
 * Решение по замене принимается в панели согласования, поэтому здесь только подбор.
 */
export function PendingItems({ items, waitingIds }: PendingItemsProps) {
  if (items.length === 0) {
    return null;
  }

  return (
    <section
      className="mt-4 rounded-card border border-dashed border-line-strong bg-surface-sunken p-4"
      data-testid="pending-items"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">В подборе — {items.length}</h3>
        <span className="rounded-full bg-surface px-2.5 py-1 text-sm font-medium text-muted">
          Подбираем товар
        </span>
      </div>

      <ul className="mt-3 space-y-3">
        {items.map((item) => {
          const waiting = waitingIds.includes(item.id);

          return (
            <li key={item.id} className="text-sm">
              <p className="flex flex-wrap items-baseline gap-2 font-medium text-ink">
                {item.clientName}
                {waiting ? (
                  <span className="rounded-full bg-warn-soft px-2 py-0.5 text-sm font-medium text-warn">
                    Ждёт вашего решения
                  </span>
                ) : null}
              </p>
              <div className="mt-1 flex flex-wrap gap-x-6 gap-y-1 text-ink-soft">
                <span>
                  {item.quantity} {item.unit}
                </span>
                <span>
                  Цена: <span className="font-medium text-ink">—</span>
                </span>
                <span>
                  Сумма: <span className="font-medium text-ink">—</span>
                </span>
                <span>Срок: уточняется</span>
              </div>
            </li>
          );
        })}
      </ul>

      <p className="mt-3 text-sm text-muted">
        Позиция не входит в счёт и в итог: цену и срок отгрузки сообщим, когда подберём товар.
      </p>
    </section>
  );
}
