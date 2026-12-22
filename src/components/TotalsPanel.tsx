import { getTotalCaption, type OrderTotals } from '../domain/order';
import type { OrderStageKey } from '../domain/status';
import { formatRub } from '../lib/money';
import { pluralRu } from '../lib/plural';

interface TotalsPanelProps {
  totals: OrderTotals;
  /** Стадия заявки: у отменённой и полученной сумма подписывается иначе. */
  stage: OrderStageKey | null;
}

/**
 * Итог подписан явно: «по 9 из 10 позиций» и оговоркой, что сумма может
 * измениться. Иначе покупатель считает итог окончательным. Для отменённой
 * заявки это не итог, а справочная сумма: счёт не выставлялся.
 */
export function TotalsPanel({ totals, stage }: TotalsPanelProps) {
  const sourcingWord = pluralRu(totals.sourcingCount, 'позиции', 'позициям', 'позициям');

  return (
    <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div
        className="max-w-md space-y-1 text-sm leading-relaxed text-muted"
        data-testid="totals-note"
      >
        {stage === 'cancelled' ? (
          <p>
            Счёт не выставлялся: заявка отменена. Сумма показана справочно по подобранным позициям.
          </p>
        ) : stage === 'received' ? (
          <p>Подбор ещё не начался: цены и сроки не определены, счёт не выставлен.</p>
        ) : totals.hasPending ? (
          <p>
            Итог может измениться: по {totals.sourcingCount} {sourcingWord} из {totals.totalCount}{' '}
            цена ещё не определена. В счёт и в итог входят только подобранные позиции.
          </p>
        ) : totals.substitutionCount > 0 ? (
          <p>Замена не входит в итог, пока вы её не согласуете.</p>
        ) : totals.excludedCount > 0 ? (
          <p>
            Итог окончательный: в заказ вошли {totals.matchedCount} из {totals.totalCount} позиций.
            Остальные не учитываются.
          </p>
        ) : (
          <p>Все позиции подобраны, итог окончательный.</p>
        )}
        <p>НДС отдельной строкой не выделяется. Учебные данные.</p>
      </div>

      <div className="sm:text-right">
        <p
          className="text-sm font-medium tracking-wide text-muted uppercase"
          data-testid="total-caption"
        >
          {getTotalCaption(totals, stage)}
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
