import type { OrderTotals } from '../domain/order';
import { formatRub } from '../lib/money';

interface TotalsPanelProps {
  totals: OrderTotals;
}

/**
 * Итог подписан явно: «по 9 из 10 позиций» и оговоркой, что сумма может
 * измениться. Иначе покупатель считает итог окончательным.
 */
export function TotalsPanel({ totals }: TotalsPanelProps) {
  return (
    <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="max-w-md space-y-1 text-sm leading-relaxed text-muted">
        {totals.hasPending ? (
          <p>
            Итог может измениться: по {totals.sourcingCount} позиции из {totals.totalCount} цена ещё
            не определена. В счёт и в итог входят только подобранные позиции.
          </p>
        ) : totals.substitutionCount > 0 ? (
          <p>Замена не входит в итог, пока вы её не согласуете.</p>
        ) : totals.excludedCount > 0 ? (
          <p>
            Итог окончательный: в заказ вошли {totals.matchedCount} позиций, {totals.excludedCount}{' '}
            не вошла и не учитывается.
          </p>
        ) : (
          <p>Все позиции подобраны, итог окончательный.</p>
        )}
        <p>НДС отдельной строкой не выделяется. Учебные данные.</p>
      </div>

      <div className="sm:text-right">
        <p className="text-sm font-medium tracking-wide text-muted uppercase">
          Итого по {totals.matchedCount} из {totals.totalCount} позиций
        </p>
        <p
          className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
          data-testid="order-total"
        >
          {formatRub(totals.totalKopecks)}
        </p>
      </div>
    </div>
  );
}
