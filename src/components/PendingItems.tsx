import type { OrderStageKey } from '../domain/status';
import type { SourcingOrderItem } from '../types/order';

interface PendingItemsProps {
  items: SourcingOrderItem[];
  /** Позиции, по которым сервер ждёт решения покупателя. */
  waitingIds: number[];
  /** Стадия заявки задаёт слова: подбор ещё не начался, идёт или остановлен. */
  stage: OrderStageKey | null;
}

/**
 * Позиции, по которым ещё нет предложения. Отдельный блок нужен, чтобы
 * отсутствие цены не читалось ни как бесплатный товар, ни как ошибка.
 * Одна и та же позиция `sourcing` звучит по-разному: в полученной заявке
 * подбор ещё не начался, в отменённой — уже не продолжится.
 */
export function PendingItems({ items, waitingIds, stage }: PendingItemsProps) {
  if (items.length === 0) {
    return null;
  }

  const stopped = stage === 'cancelled';
  const notStarted = stage === 'received';
  const title = stopped
    ? `Подбор остановлен — ${items.length}`
    : notStarted
      ? `${items.length === 1 ? 'Ожидает' : 'Ожидают'} подбора — ${items.length}`
      : `В подборе — ${items.length}`;
  const badge = stopped
    ? 'Заявка отменена'
    : notStarted
      ? 'Подбор ещё не начался'
      : 'Подбираем товар';
  const eta = stopped ? 'не определялся' : notStarted ? 'не определён' : 'уточняется';
  const footer = stopped
    ? 'Заявка отменена: цены и сроки по этим позициям не определялись, в заказ они не войдут.'
    : notStarted
      ? 'Цену и срок сообщим, когда начнём подбор. В счёт и в итог эти позиции пока не входят.'
      : items.length === 1
        ? 'Позиция не входит в счёт и в итог: цену и срок отгрузки сообщим, когда подберём товар.'
        : 'Позиции не входят в счёт и в итог: цену и срок отгрузки сообщим, когда подберём товар.';

  return (
    <section
      className="mt-4 rounded-card border border-dashed border-line-strong bg-surface-sunken p-4"
      data-testid="pending-items"
      data-pending-mode={stopped ? 'stopped' : notStarted ? 'not_started' : 'in_progress'}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        <span className="rounded-full bg-surface px-2.5 py-1 text-sm font-medium text-muted">
          {badge}
        </span>
      </div>

      <ul className="mt-3 space-y-3">
        {items.map((item) => {
          const waiting = !stopped && waitingIds.includes(item.id);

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
                <span>Срок: {eta}</span>
              </div>
            </li>
          );
        })}
      </ul>

      <p className="mt-3 text-sm text-muted">{footer}</p>
    </section>
  );
}
