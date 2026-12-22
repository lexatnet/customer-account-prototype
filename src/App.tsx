import orderData from './data/order.json';
import { ActionBanner } from './components/ActionBanner';
import { ItemsTable } from './components/ItemsTable';
import { ItemCards } from './components/ItemCards';
import { OrderHeader } from './components/OrderHeader';
import { PayerCard } from './components/PayerCard';
import { PendingItems } from './components/PendingItems';
import { StatusStepper } from './components/StatusStepper';
import { TotalsPanel } from './components/TotalsPanel';
import { getMatchedItems, getPendingItems, getTotals } from './domain/order';
import { formatRub } from './lib/money';
import { DEFAULT_STAGE, getStage } from './domain/status';
import type { Order } from './types/order';

// Загрузка и валидация данных появятся на этапе демо-состояний; пока — приведение типа.
const order = orderData as Order;
const totals = getTotals(order);
const matchedItems = getMatchedItems(order);
const pendingItems = getPendingItems(order);
const stage = DEFAULT_STAGE;
const currentStage = getStage(stage);

export default function App() {
  return (
    <div className="min-h-dvh bg-bg text-ink">
      <div className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-baseline gap-2 px-4 py-3 sm:px-6">
          <span className="text-sm font-semibold tracking-wide text-ink uppercase">
            Кабинет покупателя
          </span>
          <span className="text-sm text-muted">учебный прототип</span>
        </div>
      </div>

      <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 pt-6 pb-24 sm:px-6 sm:pt-8 md:pb-8">
        <section className="rounded-card border border-line bg-surface p-4 sm:p-6">
          <OrderHeader order={order} totals={totals} />

          <div className="mt-5 border-t border-line pt-4">
            <p className="text-sm text-ink-soft">
              <span className="font-semibold text-ink">
                {currentStage?.title ?? 'Статус заявки'}
              </span>
              {currentStage ? ` — ${currentStage.description}` : null}
            </p>
            <div className="mt-4">
              <StatusStepper stage={stage} />
            </div>
          </div>

          <div className="mt-4 empty:hidden">
            <ActionBanner stage={stage} />
          </div>
        </section>

        <section className="rounded-card border border-line bg-surface p-4 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold text-ink">Товары</h2>
            <p className="text-sm text-muted">
              {totals.matchedCount} подобранных позиций из {totals.totalCount}
            </p>
          </div>

          <div className="mt-3 hidden md:block">
            <ItemsTable items={matchedItems} />
          </div>
          <div className="mt-3 md:hidden">
            <ItemCards items={matchedItems} />
          </div>

          <PendingItems items={pendingItems} />
          <TotalsPanel totals={totals} />
        </section>

        <PayerCard payer={order.payer} />
      </main>

      {/* На телефоне итог всегда на виду: список из девяти позиций длинный. */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div>
            <p className="text-sm text-muted">
              Итого по {totals.matchedCount} из {totals.totalCount} позиций
            </p>
            <p className="text-lg font-semibold text-ink" data-testid="sticky-total">
              {formatRub(totals.totalKopecks)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
