import {
  formatMatchedOfTotal,
  getDisplayedTotalKopecks,
  getTotalCaption,
  type OrderTotals,
} from '../domain/order';
import type { OrderStageKey } from '../domain/status';
import { formatRub } from '../lib/money';
import { formatPositions } from '../lib/plural';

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
            Итог может измениться: {formatPositions(totals.sourcingCount)} из {totals.totalCount}{' '}
            ещё без цены. В счёт и в итог входят только подобранные позиции.
          </p>
        ) : totals.substitutionCount > 0 ? (
          <p>
            {totals.substitutionCount > 1
              ? 'Замены не входят в итог, пока вы их не согласуете.'
              : 'Замена не входит в итог, пока вы её не согласуете.'}
            {totals.excludedCount > 0
              ? ` ${formatPositions(totals.excludedCount)} уже ${
                  totals.excludedCount === 1 ? 'исключена' : 'исключены'
                }: товар и замена не найдены.`
              : ''}
          </p>
        ) : totals.excludedCount > 0 ? (
          <p>
            Итог окончательный: в заказе{' '}
            {formatMatchedOfTotal(totals.matchedCount, totals.totalCount)}, остальные не
            учитываются.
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
          {getDisplayedTotalKopecks(totals, stage) === null ? '—' : formatRub(totals.totalKopecks)}
        </p>
      </div>
    </div>
  );
}
