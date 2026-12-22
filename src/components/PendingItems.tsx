import { formatEta } from '../lib/eta';
import { formatRubExact } from '../lib/money';
import type { SourcingOrderItem, SubstitutionOrderItem } from '../types/order';

interface PendingItemsProps {
  items: SourcingOrderItem[];
  /** Позиции с предложенной заменой: решение за покупателем. */
  substitutions: SubstitutionOrderItem[];
}

/**
 * Позиции, по которым ещё нет окончательного предложения. Отдельный блок нужен,
 * чтобы отсутствие цены не читалось ни как бесплатный товар, ни как ошибка,
 * а замена не выглядела уже включённой в заказ.
 */
export function PendingItems({ items, substitutions }: PendingItemsProps) {
  if (items.length === 0 && substitutions.length === 0) {
    return null;
  }

  const waitingForDecision = substitutions.length > 0;

  return (
    <section
      className="mt-4 rounded-card border border-dashed border-line-strong bg-surface-sunken p-4"
      data-testid="pending-items"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">
          {waitingForDecision
            ? `Ждут решения — ${substitutions.length}`
            : `В подборе — ${items.length}`}
        </h3>
        <span className="rounded-full bg-surface px-2.5 py-1 text-sm font-medium text-muted">
          {waitingForDecision ? 'Нужно согласование' : 'Подбираем товар'}
        </span>
      </div>

      <ul className="mt-3 space-y-3">
        {substitutions.map((item) => (
          <li key={item.id} className="text-sm" data-testid="substitution-item">
            <p className="font-medium text-ink">{item.clientName}</p>
            <p className="mt-1 text-ink-soft">
              <span className="text-muted" aria-hidden="true">
                →
              </span>{' '}
              {item.supplierName} · арт. {item.supplierSku}
            </p>
            <div className="mt-1 flex flex-wrap gap-x-6 gap-y-1 text-ink-soft">
              <span>
                {item.quantity} {item.unit}
              </span>
              <span>
                Цена:{' '}
                <span className="font-medium text-ink">
                  {formatRubExact(item.unitPriceKopecks)}
                </span>
              </span>
              <span>
                Сумма:{' '}
                <span className="font-medium text-ink">
                  {formatRubExact(item.lineTotalKopecks)}
                </span>
              </span>
              <span>Срок: {formatEta(item.eta)}</span>
            </div>
          </li>
        ))}

        {items.map((item) => (
          <li key={item.id} className="text-sm">
            <p className="font-medium text-ink">{item.clientName}</p>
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
        ))}
      </ul>

      <p className="mt-3 text-sm text-muted">
        {waitingForDecision
          ? 'Замена не входит в счёт и в итог, пока вы её не согласуете.'
          : 'Позиция не входит в счёт и в итог: цену и срок отгрузки сообщим, когда подберём товар.'}
      </p>
    </section>
  );
}
