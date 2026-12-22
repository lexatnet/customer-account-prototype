import { getOffChainStage, getStage, isActionRequired, type OrderStageKey } from '../domain/status';

interface ActionBannerProps {
  stage: OrderStageKey;
}

/**
 * Показывается только там, где покупатель действительно должен что-то сделать.
 * Оплата и уточнение — разные действия, поэтому у них разные тон и текст.
 */
export function ActionBanner({ stage }: ActionBannerProps) {
  if (!isActionRequired(stage)) {
    return null;
  }

  const isClarification = stage === 'needs_clarification';
  const offChain = getOffChainStage(stage);
  const chainStage = getStage(stage);

  const title = isClarification
    ? 'Нужно ваше уточнение'
    : 'Нужно ваше действие: проверьте предложение и оплатите счёт';
  const description = isClarification
    ? (offChain?.description ?? '')
    : (chainStage?.nextHint ?? '');

  return (
    <div
      className={`rounded-card border-l-4 px-4 py-3 ${
        isClarification ? 'border-warn bg-warn-soft' : 'border-accent bg-accent-soft'
      }`}
      role="status"
    >
      <p className={`text-sm font-semibold ${isClarification ? 'text-warn' : 'text-accent-ink'}`}>
        {title}
      </p>
      <p className="mt-1 text-sm text-ink-soft">{description}</p>
    </div>
  );
}
