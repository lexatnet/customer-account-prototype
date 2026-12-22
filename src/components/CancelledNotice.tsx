import { getOffChainStage } from '../domain/status';

/**
 * Отменённая заявка не проходит цепочку этапов: показывать пять шагов
 * прогресса — обещать продолжение, которого не будет. Вместо цепочки —
 * одна панель с тем, что случилось и что делать дальше.
 */
export function CancelledNotice() {
  const stage = getOffChainStage('cancelled');

  return (
    <section
      className="rounded-card border-l-4 border-danger bg-danger-soft px-4 py-3"
      aria-labelledby="cancelled-title"
      data-testid="cancelled-notice"
    >
      <h2 id="cancelled-title" className="text-sm font-semibold text-danger">
        {stage?.title ?? 'Заявка отменена'}
      </h2>
      <p className="mt-1 text-sm text-ink-soft">{stage?.description}</p>
      <p className="mt-1 text-sm text-muted">{stage?.nextHint}</p>
    </section>
  );
}
