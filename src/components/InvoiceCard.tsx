import type { OrderTotals } from '../domain/order';
import { isInvoiceAvailable, type OrderStageKey } from '../domain/status';
import { formatRub } from '../lib/money';
import type { Invoice } from '../types/order';

interface InvoiceCardProps {
  invoice: Invoice;
  totals: OrderTotals;
  stage: OrderStageKey;
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true" fill="none">
      <path
        d="M8 2.5v7m0 0L5 6.5m3 3l3-3M3.5 12.5h9"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Путь к файлу строится от base: на GitHub Pages приложение живёт в подкаталоге. */
export const INVOICE_URL = `${import.meta.env.BASE_URL}invoice/invoice-demo.pdf`;

function invoiceUnavailableText(stage: OrderStageKey): string {
  if (stage === 'cancelled') {
    return 'Заявка отменена, счёт не формируется.';
  }

  if (stage === 'needs_clarification') {
    return 'Счёт появится, когда ответите на уточнение и мы закончим подбор.';
  }

  return 'Счёт появится, когда подберём товары и сформируем предложение.';
}

export function InvoiceCard({ invoice, totals, stage }: InvoiceCardProps) {
  const available = isInvoiceAvailable(stage);

  return (
    <section
      className="rounded-card border border-line bg-surface p-4 sm:p-5"
      aria-labelledby="invoice-title"
      data-testid="invoice-card"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <div>
          <h2
            id="invoice-title"
            className="text-sm font-semibold tracking-wide text-muted uppercase"
          >
            Счёт на оплату
          </h2>

          {available ? (
            <>
              <p className="mt-1 text-base font-semibold text-ink">Счёт №{invoice.number}</p>
              <p className="mt-0.5 text-sm text-ink-soft">
                {formatRub(totals.totalKopecks)} · {totals.matchedCount} из {totals.totalCount}{' '}
                позиций
              </p>
              <p className="mt-1 text-sm text-muted">{invoice.note}</p>
            </>
          ) : (
            <p className="mt-1 max-w-md text-sm text-ink-soft">{invoiceUnavailableText(stage)}</p>
          )}
        </div>

        {available ? (
          <a
            href={INVOICE_URL}
            download={invoice.filename}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-control bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-ink"
            data-testid="invoice-download"
          >
            <DownloadIcon />
            Скачать PDF
          </a>
        ) : null}
      </div>
    </section>
  );
}
