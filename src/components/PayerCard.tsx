import type { Payer } from '../types/order';

interface PayerCardProps {
  payer: Payer;
  /** Пометка о характере данных из `meta` ответа, а не из реквизитов. */
  notice: string;
}

export function PayerCard({ payer, notice }: PayerCardProps) {
  return (
    <section
      className="rounded-card border border-line bg-surface p-4 sm:p-5"
      aria-labelledby="payer-title"
    >
      <h2 id="payer-title" className="text-sm font-semibold tracking-wide text-muted uppercase">
        Плательщик
      </h2>
      <p className="mt-2 text-base font-semibold text-ink">{payer.name}</p>

      <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-sm">
        <div className="flex gap-2">
          <dt className="text-muted">ИНН</dt>
          <dd className="text-ink-soft">{payer.inn}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted">КПП</dt>
          <dd className="text-ink-soft">{payer.kpp}</dd>
        </div>
        <div className="flex w-full gap-2">
          <dt className="text-muted">Адрес</dt>
          <dd className="text-ink-soft">{payer.address}</dd>
        </div>
        <div className="flex w-full gap-2">
          <dt className="text-muted">E-mail</dt>
          <dd className="text-ink-soft">
            <a
              className="-my-3 inline-block py-3 underline decoration-line-strong underline-offset-2"
              href={`mailto:${payer.email}`}
            >
              {payer.email}
            </a>
          </dd>
        </div>
      </dl>

      <p className="mt-3 border-t border-line pt-2 text-sm text-muted">{notice}</p>
    </section>
  );
}
