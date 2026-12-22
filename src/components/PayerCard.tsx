import type { Payer } from '../types/order';

interface PayerCardProps {
  payer: Payer;
}

export function PayerCard({ payer }: PayerCardProps) {
  return (
    <section
      className="rounded-card border border-line bg-surface p-4 sm:p-5"
      aria-labelledby="payer-title"
    >
      <h2 id="payer-title" className="text-xs font-semibold tracking-wide text-muted uppercase">
        Плательщик
      </h2>
      <p className="mt-2 text-base font-semibold text-ink">{payer.name}</p>

      <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <div className="flex gap-2">
          <dt className="w-12 shrink-0 text-muted">ИНН</dt>
          <dd className="text-ink-soft">{payer.inn}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="w-12 shrink-0 text-muted">КПП</dt>
          <dd className="text-ink-soft">{payer.kpp}</dd>
        </div>
        <div className="flex gap-2 sm:col-span-2">
          <dt className="w-12 shrink-0 text-muted">Адрес</dt>
          <dd className="text-ink-soft">{payer.address}</dd>
        </div>
        <div className="flex gap-2 sm:col-span-2">
          <dt className="w-12 shrink-0 text-muted">E-mail</dt>
          <dd className="text-ink-soft">
            <a
              className="underline decoration-line-strong underline-offset-2"
              href={`mailto:${payer.email}`}
            >
              {payer.email}
            </a>
          </dd>
        </div>
      </dl>

      <p className="mt-3 border-t border-line pt-2 text-xs text-muted">{payer.note}</p>
    </section>
  );
}
