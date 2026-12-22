import { ORDER_STAGES, getPausedAt, getStageIndex, type OrderStageKey } from '../domain/status';

type StepState = 'done' | 'current' | 'paused' | 'future';

interface StatusStepperProps {
  stage: OrderStageKey;
}

const CIRCLE_CLASS: Record<StepState, string> = {
  done: 'bg-ok text-white',
  current: 'bg-accent text-white ring-4 ring-accent-soft',
  paused: 'bg-warn text-white ring-4 ring-warn-soft',
  future: 'border border-line bg-surface-sunken text-muted',
};

const LABEL_CLASS: Record<StepState, string> = {
  done: 'text-ink-soft',
  current: 'font-semibold text-ink',
  paused: 'font-semibold text-warn',
  future: 'text-muted',
};

const STATE_NOTE: Record<StepState, string> = {
  done: ' — пройден',
  current: ' — сейчас',
  paused: ' — на паузе, ждём ваш ответ',
  future: ' — впереди',
};

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true" fill="none">
      <path
        d="M3.5 8.5l3 3 6-7"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true" fill="currentColor">
      <rect x="4.5" y="3.5" width="2.4" height="9" rx="1" />
      <rect x="9.1" y="3.5" width="2.4" height="9" rx="1" />
    </svg>
  );
}

export function StatusStepper({ stage }: StatusStepperProps) {
  const stageIndex = getStageIndex(stage);
  const pausedAt = getPausedAt(stage);
  const pausedIndex = pausedAt === null ? null : getStageIndex(pausedAt);
  const currentIndex = stageIndex ?? pausedIndex;
  const isPaused = stageIndex === null && pausedIndex !== null;

  const caption =
    currentIndex === null
      ? 'Состояние вне этапов обработки'
      : `Этап ${currentIndex + 1} из ${ORDER_STAGES.length}${isPaused ? ' · на паузе' : ''}`;

  return (
    <>
      <p className="mb-2 text-sm text-muted md:hidden">{caption}</p>
      <ol className="space-y-2 md:flex md:gap-0 md:space-y-0" aria-label="Этапы обработки заявки">
        {ORDER_STAGES.map((item, index) => {
          const state: StepState =
            currentIndex === null
              ? 'future'
              : index < currentIndex
                ? 'done'
                : index === currentIndex
                  ? isPaused
                    ? 'paused'
                    : 'current'
                  : 'future';
          const isLast = index === ORDER_STAGES.length - 1;

          return (
            <li
              key={item.key}
              className="flex items-center gap-2.5 md:flex-1 md:flex-col md:items-stretch"
              aria-current={index === currentIndex ? 'step' : undefined}
            >
              <div className="flex items-center md:mb-2">
                <span
                  className={`flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${CIRCLE_CLASS[state]}`}
                  aria-hidden="true"
                >
                  {state === 'done' ? (
                    <CheckIcon />
                  ) : state === 'paused' ? (
                    <PauseIcon />
                  ) : (
                    index + 1
                  )}
                </span>
                {!isLast && (
                  <span
                    className={`hidden h-px flex-1 md:block ${state === 'done' ? 'bg-ok/40' : 'bg-line'}`}
                    aria-hidden="true"
                  />
                )}
              </div>
              <p className={`text-sm leading-snug md:pr-3 ${LABEL_CLASS[state]}`}>
                {item.label}
                <span className="sr-only">{STATE_NOTE[state]}</span>
              </p>
            </li>
          );
        })}
      </ol>
    </>
  );
}
