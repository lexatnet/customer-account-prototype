import { formatMatchedOfTotal, type OrderTotals } from '../domain/order';
import type { OrderStageKey } from '../domain/status';
import { formatRub } from '../lib/money';
import type { Invoice } from '../types/order';

interface InvoiceCardProps {
  invoice: Invoice | null;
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

/** Путь из ответа относительный: на GitHub Pages приложение живёт в подкаталоге. */
export function invoiceHref(invoice: Invoice): string {
  return `${import.meta.env.BASE_URL}${invoice.downloadUrl.replace(/^\/+/, '')}`;
}

/** Имя файла берём из адреса: контракт отдаёт ссылку, а не отдельное поле. */
export function invoiceFilename(invoice: Invoice): string {
  return invoice.downloadUrl.split('/').pop() ?? 'invoice.pdf';
}

function invoiceUnavailableText(stage: OrderStageKey, substitutionCount: number): string {
  if (stage === 'cancelled') {
    return 'Заявка отменена, счёт не формируется.';
  }

  if (stage === 'awaiting_approval') {
    return substitutionCount > 0
      ? 'Счёт выставим после согласования замены.'
      : 'Счёт выставим, когда состав заказа будет окончательным.';
  }

  return 'Счёт появится, когда подберём товары и сформируем предложение.';
}

export function InvoiceCard({ invoice, totals, stage }: InvoiceCardProps) {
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

          {invoice ? (
            <>
              <p className="mt-1 text-base font-semibold text-ink">Счёт №{invoice.number}</p>
              <p className="mt-0.5 text-sm text-ink-soft">
                {formatRub(invoice.totalKopecks)} ·{' '}
                {formatMatchedOfTotal(totals.matchedCount, totals.totalCount)}
              </p>
              {invoice.training ? (
                <p className="mt-1 text-sm text-muted">Учебный счёт. Не для реальных платежей.</p>
              ) : null}
            </>
          ) : (
            <p className="mt-1 max-w-md text-sm text-ink-soft">
              {invoiceUnavailableText(stage, totals.substitutionCount)}
            </p>
          )}
        </div>

        {invoice ? (
          <a
            href={invoiceHref(invoice)}
            download={invoiceFilename(invoice)}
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
