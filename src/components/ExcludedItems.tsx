import type { ExcludedOrderItem } from '../types/order';

interface ExcludedItemsProps {
  items: ExcludedOrderItem[];
}

/** Тексты причин: сервер присылает код, слова живут здесь. */
const REASON_TEXT: Record<string, string> = {
  not_sourced: 'не удалось подобрать товар и замену',
  substitution_declined: 'вы отказались от замены',
};

function reasonText(code: string): string {
  return REASON_TEXT[code] ?? 'не вошла в заказ';
}

/**
 * Позиции, которые не попали в заказ. Отдельно от «В подборе»: подбор по ним
 * уже закончен, и ждать цены бессмысленно — иначе покупатель будет ждать
 * счёт, в который они не войдут.
 */
export function ExcludedItems({ items }: ExcludedItemsProps) {
  if (items.length === 0) {
    return null;
  }

  return (
    <section
      className="mt-4 rounded-card border border-line bg-surface-sunken p-4"
      data-testid="excluded-items"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">Не вошло в заказ — {items.length}</h3>
        <span className="rounded-full bg-surface px-2.5 py-1 text-sm font-medium text-muted">
          Подбор по ним закрыт
        </span>
      </div>

      <ul className="mt-3 space-y-3">
        {items.map((item) => (
          <li key={item.id} className="text-sm">
            <p className="font-medium text-ink">{item.clientName}</p>
            <div className="mt-1 flex flex-wrap gap-x-6 gap-y-1 text-ink-soft">
              <span>
                {item.quantity} {item.unit}
              </span>
              <span>Причина: {reasonText(item.reasonCode)}</span>
            </div>
          </li>
        ))}
      </ul>

      <p className="mt-3 text-sm text-muted">
        Эти позиции не входят ни в счёт, ни в итог. Если они нужны — оформите новую заявку.
      </p>
    </section>
  );
}
