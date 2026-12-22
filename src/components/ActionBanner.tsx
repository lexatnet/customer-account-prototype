import { getNextStepText, getStateDescription, type OrderStageKey } from '../domain/status';

interface ActionBannerProps {
  stage: OrderStageKey;
  /** Требуется ли действие покупателя — флаг из ответа сервера, не вывод из этапа. */
  requiresAction: boolean;
}

/**
 * Показывается только там, где покупатель действительно должен что-то сделать.
 * Согласование замены и оплата — разные действия, поэтому у них разные тон и текст.
 */
export function ActionBanner({ stage, requiresAction }: ActionBannerProps) {
  if (!requiresAction) {
    return null;
  }

  const isApproval = stage === 'awaiting_approval';

  const title = isApproval
    ? 'Нужно согласовать замену'
    : 'Нужно ваше действие: проверьте предложение и оплатите счёт';
  const description = isApproval ? getStateDescription(stage) : getNextStepText(stage);

  return (
    <div
      className={`rounded-card border-l-4 px-4 py-3 ${
        isApproval ? 'border-warn bg-warn-soft' : 'border-accent bg-accent-soft'
      }`}
      role="status"
    >
      <p className={`text-sm font-semibold ${isApproval ? 'text-warn' : 'text-accent-ink'}`}>
        {title}
      </p>
      <p className="mt-1 text-sm text-ink-soft">{description}</p>
    </div>
  );
}
