import { useEffect, useState } from 'react';

import { DEMO_ORDER_NUMBER } from './api';
import {
  DEFAULT_DEMO_STATE,
  demoDecisionState,
  demoOrderPath,
  demoStateStageKey,
  isDemoStateKey,
  type DemoStateKey,
} from './api/demo';
import { toOrder } from './api/mapper';
import { ActionBanner } from './components/ActionBanner';
import { ApprovalPanel } from './components/ApprovalPanel';
import { CancelledNotice } from './components/CancelledNotice';
import { DemoStateSwitcher } from './components/DemoStateSwitcher';
import { ExcludedItems } from './components/ExcludedItems';
import { InvoiceCard, invoiceFilename, invoiceHref } from './components/InvoiceCard';
import { ItemCards } from './components/ItemCards';
import { ItemsTable } from './components/ItemsTable';
import { OrderError } from './components/OrderError';
import { OrderHeader } from './components/OrderHeader';
import { OrderSkeleton } from './components/OrderSkeleton';
import { PayerCard } from './components/PayerCard';
import { PendingItems } from './components/PendingItems';
import { StatusStepper } from './components/StatusStepper';
import { TotalsPanel } from './components/TotalsPanel';
import {
  formatMatchedOfTotal,
  getDisplayedTotalKopecks,
  getExcludedItems,
  getMatchedItems,
  getSourcingItems,
  getSubstitutionItems,
  getTotalCaption,
  getTotals,
} from './domain/order';
import {
  getNextStepText,
  getStateDescription,
  getStateTitle,
  getStageIndex,
  isChainStopped,
  parseOrderStage,
} from './domain/status';
import { collectOrderProblems } from './domain/validate';
import { useOrder } from './hooks/useOrder';
import { formatRub } from './lib/money';
import type { Order } from './types/order';

function readDemoStateFromUrl(): DemoStateKey {
  const value = new URLSearchParams(window.location.search).get('state');

  return isDemoStateKey(value) ? value : DEFAULT_DEMO_STATE;
}

export default function App() {
  const [demoState, setDemoState] = useState<DemoStateKey>(readDemoStateFromUrl);
  const { state, retry } = useOrder(demoOrderPath(DEMO_ORDER_NUMBER, demoState));

  function changeDemoState(next: DemoStateKey) {
    if (next === demoState) {
      return;
    }

    setDemoState(next);

    const url = new URL(window.location.href);
    url.searchParams.set('state', next);
    window.history.pushState({ demoState: next }, '', url);
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }

  useEffect(() => {
    function handlePopState() {
      setDemoState(readDemoStateFromUrl());
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }

    window.addEventListener('popstate', handlePopState);

    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  return (
    <div className="min-h-dvh bg-bg text-ink">
      <div className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-sm font-semibold tracking-wide text-ink uppercase">
              Кабинет покупателя
            </span>
            <span className="text-sm text-muted">учебный прототип</span>
          </div>
          <div className="hidden md:block">
            <DemoStateSwitcher stage={demoState} onChange={changeDemoState} variant="header" />
          </div>
        </div>
      </div>

      <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 pt-6 pb-24 sm:px-6 sm:pt-8 md:pb-8">
        <div className="md:hidden">
          <DemoStateSwitcher stage={demoState} onChange={changeDemoState} variant="inline" />
        </div>

        {state.status === 'loading' ? <OrderSkeleton /> : null}
        {state.status === 'error' ? <OrderError error={state.error} onRetry={retry} /> : null}
        {state.status === 'ready' ? (
          <OrderView
            order={toOrder(state.order)}
            demoState={demoState}
            onChangeDemoState={changeDemoState}
          />
        ) : null}
      </main>
    </div>
  );
}

interface OrderViewProps {
  order: Order;
  demoState: DemoStateKey;
  onChangeDemoState: (next: DemoStateKey) => void;
}

function OrderView({ order, demoState, onChangeDemoState }: OrderViewProps) {
  const totals = getTotals(order);
  const matched = getMatchedItems(order);
  const sourcing = getSourcingItems(order);
  const substitutions = getSubstitutionItems(order);
  const excluded = getExcludedItems(order);
  const stage = parseOrderStage(order.statusKey);

  // Расхождение итогов — дефект данных: показываем в консоли, страницу не ломаем.
  const problems = collectOrderProblems(order);

  if (problems.length > 0) {
    console.warn(`Заявка ${order.number}:`, problems);
  }

  return (
    <div className="contents" data-testid="order-view">
      <section className="rounded-card border border-line bg-surface p-4 sm:p-6">
        <OrderHeader order={order} totals={totals} />

        <div className="mt-5 border-t border-line pt-4">
          {stage === null ? (
            <p className="text-sm text-ink-soft" data-testid="unknown-stage">
              <span className="font-semibold text-ink">Состояние обновляется</span> — мы получили
              новое состояние заявки, но пока не умеем его показать. Обновите страницу позже.
            </p>
          ) : isChainStopped(stage) ? (
            <CancelledNotice />
          ) : (
            <>
              {getStageIndex(stage) === null ? null : (
                <p className="text-sm text-ink-soft">
                  <span className="font-semibold text-ink">{getStateTitle(stage)}</span>
                  {' — '}
                  <span data-testid="state-description">{getStateDescription(stage, totals)}</span>
                </p>
              )}
              {order.requiresAction ? null : (
                <p className="mt-2 text-sm text-ink-soft" data-testid="next-step">
                  Дальше: {getNextStepText(stage)}
                </p>
              )}
              <div className="mt-4">
                <StatusStepper stage={stage} />
              </div>
            </>
          )}
        </div>

        {stage === null ? null : (
          <div className="mt-4 empty:hidden">
            <ActionBanner
              stage={stage}
              requiresAction={order.requiresAction}
              substitutionCount={substitutions.length}
            />
          </div>
        )}
      </section>

      <InvoiceCard
        invoice={order.invoice}
        totals={totals}
        stage={stage ?? demoStateStageKey(demoState)}
      />

      <ApprovalPanel
        items={substitutions}
        onDecide={(_itemId, decision) => onChangeDemoState(demoDecisionState(demoState, decision))}
      />

      <section className="rounded-card border border-line bg-surface p-4 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-ink">Товары</h2>
          <p className="text-sm text-muted">
            {formatMatchedOfTotal(totals.matchedCount, totals.totalCount)}
          </p>
        </div>

        {matched.length > 0 ? (
          <>
            <div className="mt-3 hidden md:block">
              <ItemsTable items={matched} />
            </div>
            <div className="mt-3 md:hidden">
              <ItemCards items={matched} />
            </div>
          </>
        ) : (
          <p className="mt-3 text-sm text-ink-soft">
            Пока ни одна позиция не подобрана — покажем, как только появятся предложения.
          </p>
        )}

        <PendingItems items={sourcing} waitingIds={order.actionItemIds} stage={stage} />
        <ExcludedItems items={excluded} />
        <TotalsPanel totals={totals} stage={stage} />
      </section>

      <PayerCard payer={order.payer} notice={order.notice} />

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div>
            <p className="text-sm text-muted">{getTotalCaption(totals, stage)}</p>
            <p className="text-lg font-semibold text-ink" data-testid="sticky-total">
              {getDisplayedTotalKopecks(totals, stage) === null
                ? '—'
                : formatRub(totals.totalKopecks)}
            </p>
          </div>
          {order.invoice ? (
            <a
              href={invoiceHref(order.invoice)}
              download={invoiceFilename(order.invoice)}
              className="inline-flex min-h-11 items-center justify-center rounded-control bg-accent px-4 text-sm font-semibold text-white"
            >
              Скачать счёт
            </a>
          ) : null}
        </div>
      </div>
    </div>
  );
}
