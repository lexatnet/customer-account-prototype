import { formatEta } from '../lib/eta';
import { formatRubExact } from '../lib/money';
import type { SubstitutionOrderItem } from '../types/order';

/** Решение покупателя по предложенной замене. */
export type ApprovalDecision = 'approve' | 'exclude';

interface ApprovalPanelProps {
  items: SubstitutionOrderItem[];
  /** Позиции, по которым сервер ждёт решения: приходят в `status.reason.itemIds`. */
  waitingIds: number[];
  onDecide: (itemId: number, decision: ApprovalDecision) => void;
}

/**
 * Решение по замене. Без кнопок состояние «согласование» — тупик: покупатель
 * видит аналог, но не может ни принять его, ни отказаться, и заказ стоит.
 * В демо кнопки переключают состояние заявки; в настоящем API — отправляли бы
 * решение и перечитывали заказ.
 */
export function ApprovalPanel({ items, waitingIds, onDecide }: ApprovalPanelProps) {
  if (items.length === 0) {
    return null;
  }

  const multiple = items.length > 1;
  const heading = multiple ? 'Согласуйте замены' : 'Согласуйте замену';
  const explanation = multiple
    ? 'Точного совпадения по этим позициям нет. Если аналоги подходят, добавим их в заказ и перевыставим счёт; если нет — позиции не войдут в заказ, счёт останется прежним.'
    : 'Точного совпадения по позиции нет. Если аналог подходит, добавим его в заказ и перевыставим счёт; если нет — позиция не войдёт в заказ, счёт останется прежним.';
  const footer = multiple
    ? 'Пока решение не принято по всем заменам, заказ стоит на шаге «Подбор» и счёт не выставлен.'
    : 'Пока решение не принято, заказ стоит на шаге «Подбор» и счёт не выставлен.';

  return (
    <section
      className="rounded-card border border-warn bg-warn-soft p-4 sm:p-6"
      data-testid="approval-panel"
    >
      <h2 className="text-base font-semibold text-ink">{heading}</h2>
      <p className="mt-1 text-sm text-ink-soft">{explanation}</p>

      <ul className="mt-4 space-y-4">
        {items.map((item) => (
          <li
            key={item.id}
            className="rounded-card border border-line bg-surface p-4"
            data-testid="substitution-item"
          >
            <p className="flex flex-wrap items-baseline gap-2 text-sm font-medium text-ink">
              {item.clientName} · {item.quantity} {item.unit}
              {waitingIds.includes(item.id) ? (
                <span
                  className="rounded-full bg-warn-soft px-2 py-0.5 text-sm font-medium text-warn"
                  data-testid="waiting-badge"
                >
                  Ждёт вашего решения
                </span>
              ) : null}
            </p>
            <p className="mt-1 text-sm text-ink-soft">
              Предлагаем: {item.supplierName} · арт. {item.supplierSku}
            </p>

            <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink-soft">
              <div className="flex gap-1.5">
                <dt className="text-muted">Цена:</dt>
                <dd className="font-medium text-ink">{formatRubExact(item.unitPriceKopecks)}</dd>
              </div>
              <div className="flex gap-1.5">
                <dt className="text-muted">Сумма:</dt>
                <dd className="font-medium text-ink">{formatRubExact(item.lineTotalKopecks)}</dd>
              </div>
              <div className="flex gap-1.5">
                <dt className="text-muted">Срок:</dt>
                <dd>{formatEta(item.eta)}</dd>
              </div>
            </dl>

            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => onDecide(item.id, 'approve')}
                className="inline-flex min-h-11 items-center justify-center rounded-control bg-accent px-4 text-sm font-semibold text-white"
                data-testid="approve-substitution"
                data-item-id={item.id}
              >
                Согласовать замену
              </button>
              <button
                type="button"
                onClick={() => onDecide(item.id, 'exclude')}
                className="inline-flex min-h-11 items-center justify-center rounded-control border border-line bg-surface px-4 text-sm font-medium text-ink"
                data-testid="exclude-substitution"
                data-item-id={item.id}
              >
                Исключить позицию
              </button>
            </div>
          </li>
        ))}
      </ul>

      <p className="mt-3 text-sm text-muted">{footer}</p>
    </section>
  );
}
