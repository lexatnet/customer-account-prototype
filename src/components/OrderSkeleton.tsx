/**
 * Скелетон повторяет сетку страницы, а не крутится спиннером: при загрузке
 * вёрстка не прыгает, а покупатель сразу видит, что именно появится.
 */
export function OrderSkeleton() {
  return (
    <div
      aria-busy="true"
      data-testid="order-skeleton"
      className="flex flex-col gap-4 motion-safe:animate-pulse"
    >
      <span className="sr-only">Загружаем заявку</span>

      <section className="rounded-card border border-line bg-surface p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <div className="h-3 w-28 rounded bg-surface-sunken" />
            <div className="h-7 w-56 rounded bg-surface-sunken" />
            <div className="h-3 w-44 rounded bg-surface-sunken" />
          </div>
          <div className="h-6 w-24 rounded-full bg-surface-sunken" />
        </div>

        <div className="mt-5 flex gap-2 border-t border-line pt-4">
          {[0, 1, 2, 3, 4].map((step) => (
            <div key={step} className="h-3 flex-1 rounded bg-surface-sunken" />
          ))}
        </div>
      </section>

      <section className="rounded-card border border-line bg-surface p-4 sm:p-5">
        <div className="h-3 w-32 rounded bg-surface-sunken" />
        <div className="mt-3 h-6 w-40 rounded bg-surface-sunken" />
      </section>

      <section className="rounded-card border border-line bg-surface p-4 sm:p-6">
        <div className="h-3 w-24 rounded bg-surface-sunken" />
        <div className="mt-4 space-y-3">
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="flex items-center gap-4">
              <div className="h-3 w-6 rounded bg-surface-sunken" />
              <div className="h-3 flex-1 rounded bg-surface-sunken" />
              <div className="h-3 w-20 rounded bg-surface-sunken" />
              <div className="h-3 w-16 rounded bg-surface-sunken" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
