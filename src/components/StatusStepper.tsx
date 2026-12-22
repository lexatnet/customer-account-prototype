import { ORDER_STAGES, getStageIndex, type OrderStageKey } from '../domain/status';

type StepState = 'done' | 'current' | 'future';

interface StatusStepperProps {
  stage: OrderStageKey;
}

const CIRCLE_CLASS: Record<StepState, string> = {
  done: 'bg-ok text-white',
  current: 'bg-accent text-white ring-4 ring-accent-soft',
  future: 'border border-line bg-surface-sunken text-muted',
};

const LABEL_CLASS: Record<StepState, string> = {
  done: 'text-ink-soft',
  current: 'font-semibold text-ink',
  future: 'text-muted',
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

export function StatusStepper({ stage }: StatusStepperProps) {
  const currentIndex = getStageIndex(stage);
  const caption =
    currentIndex === null
      ? 'Состояние вне этапов обработки'
      : `Этап ${currentIndex + 1} из ${ORDER_STAGES.length}`;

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
                  ? 'current'
                  : 'future';
          const isLast = index === ORDER_STAGES.length - 1;

          return (
            <li
              key={item.key}
              className="flex items-center gap-2.5 md:flex-1 md:flex-col md:items-stretch"
              aria-current={state === 'current' ? 'step' : undefined}
            >
              <div className="flex items-center md:mb-2">
                <span
                  className={`flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${CIRCLE_CLASS[state]}`}
                  aria-hidden="true"
                >
                  {state === 'done' ? <CheckIcon /> : index + 1}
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
                <span className="sr-only">
                  {state === 'done'
                    ? ' — пройден'
                    : state === 'current'
                      ? ' — сейчас'
                      : ' — впереди'}
                </span>
              </p>
            </li>
          );
        })}
      </ol>
    </>
  );
}
