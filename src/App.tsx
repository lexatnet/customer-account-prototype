import { useState } from 'react';

// Временно: страница ещё собирается из данных задания напрямую.
// Этапы 11-12 переведут её на клиент API и сгенерированные моки.
import orderData from '../materials/order.json';
import { ActionBanner } from './components/ActionBanner';
import { CancelledNotice } from './components/CancelledNotice';
import { DemoStateSwitcher } from './components/DemoStateSwitcher';
import { InvoiceCard } from './components/InvoiceCard';
import { ItemCards } from './components/ItemCards';
import { ItemsTable } from './components/ItemsTable';
import { OrderHeader } from './components/OrderHeader';
import { PayerCard } from './components/PayerCard';
import { PendingItems } from './components/PendingItems';
import { StatusStepper } from './components/StatusStepper';
import { TotalsPanel } from './components/TotalsPanel';
import { getMatchedItems, getPendingItems, getTotals } from './domain/order';
import {
  DEFAULT_STAGE,
  getPaymentStatusForStage,
  getStageIndex,
  getStateDescription,
  getStateTitle,
  isChainStopped,
  isInvoiceAvailable,
  parseOrderStage,
  type OrderStageKey,
} from './domain/status';
import { assertOrderIntegrity } from './domain/validate';
import { formatRub } from './lib/money';
import type { Order } from './types/order';

const order = orderData as Order;

// Мок-данные проверяются на входе: расхождение сумм лучше увидеть сразу.
assertOrderIntegrity(order);

const totals = getTotals(order);
const matchedItems = getMatchedItems(order);
const pendingItems = getPendingItems(order);

function readStageFromUrl(): OrderStageKey {
  return parseOrderStage(new URLSearchParams(window.location.search).get('state')) ?? DEFAULT_STAGE;
}

export default function App() {
  const [stage, setStage] = useState<OrderStageKey>(readStageFromUrl);

  function changeStage(next: OrderStageKey) {
    setStage(next);

    const url = new URL(window.location.href);
    url.searchParams.set('state', next);
    window.history.replaceState(null, '', url);
  }

  const paymentStatus = getPaymentStatusForStage(stage, order.paymentStatus);
  const invoiceAvailable = isInvoiceAvailable(stage);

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
          <OrderHeader
            order={order}
            totals={totals}
            paymentStatus={paymentStatus}
            invoiceAvailable={invoiceAvailable}
          />

          <div className="mt-5 border-t border-line pt-4">
            {isChainStopped(stage) ? (
              <CancelledNotice />
            ) : (
              <>
                {getStageIndex(stage) === null ? null : (
                  <p className="text-sm text-ink-soft">
                    <span className="font-semibold text-ink">{getStateTitle(stage)}</span>
                    {' — '}
                    {getStateDescription(stage)}
                  </p>
                )}
                <div className="mt-4">
                  <StatusStepper stage={stage} />
                </div>
              </>
            )}
          </div>

          <div className="mt-4 empty:hidden">
            <ActionBanner stage={stage} />
          </div>
        </section>

        <InvoiceCard invoice={order.invoice} totals={totals} stage={stage} />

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

        <div className="md:hidden">
          <DemoStateSwitcher stage={stage} onChange={changeStage} variant="inline" />
        </div>
      </main>

      {/* На телефоне итог и счёт всегда на виду: список из девяти позиций длинный. */}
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
          {invoiceAvailable ? (
            <a
              href={`${import.meta.env.BASE_URL}invoice/invoice-demo.pdf`}
              download={order.invoice.filename}
              className="inline-flex min-h-11 items-center justify-center rounded-control bg-accent px-4 text-sm font-semibold text-white"
            >
              Скачать счёт
            </a>
          ) : null}
        </div>
      </div>

      <DemoStateSwitcher stage={stage} onChange={changeStage} />
    </div>
  );
}
