import { formatMatchedOfTotal, type OrderTotals } from '../domain/order';
import type { Order } from '../types/order';
import { PaymentBadge } from './PaymentBadge';

interface OrderHeaderProps {
  order: Order;
  totals: OrderTotals;
}

export function OrderHeader({ order, totals }: OrderHeaderProps) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <p className="text-sm font-semibold tracking-wide text-muted uppercase">Заявка на товары</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          Заявка №{order.number}
        </h1>
        <p className="mt-1 text-sm text-ink-soft">
          Подобрано {formatMatchedOfTotal(totals.matchedCount, totals.totalCount)}
          {order.invoice ? (
            <span className="whitespace-nowrap"> · счёт {order.invoice.number}</span>
          ) : null}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end">
        <PaymentBadge paymentStatus={order.paymentStatus} />
        <span className="rounded-full border border-line bg-surface px-2.5 py-1 text-sm font-medium text-muted">
          Учебные данные
        </span>
      </div>
    </header>
  );
}
