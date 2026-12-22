import { getPaymentLabel } from '../domain/status';
import type { PaymentStatus } from '../types/order';

interface PaymentBadgeProps {
  paymentStatus: PaymentStatus;
}

export function PaymentBadge({ paymentStatus }: PaymentBadgeProps) {
  const isPaid = paymentStatus === 'paid';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
        isPaid ? 'bg-ok-soft text-ok' : 'bg-warn-soft text-warn'
      }`}
    >
      <span
        className={`size-1.5 rounded-full ${isPaid ? 'bg-ok' : 'bg-warn'}`}
        aria-hidden="true"
      />
      {getPaymentLabel(paymentStatus)}
    </span>
  );
}
