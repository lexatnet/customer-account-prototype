import { DEMO_STATE_GROUPS, type DemoStateKey } from '../api/demo';
import { getStateLabel, isOrderStageKey, type OrderStageKey } from '../domain/status';

interface DemoStateSwitcherProps {
  stage: OrderStageKey;
  onChange: (stage: OrderStageKey) => void;
  /** floating — свёрнутая плашка на десктопе; inline — блок в потоке для телефона. */
  variant?: 'floating' | 'inline';
}

/**
 * Панель для проверяющего: все состояния доступны в два клика, ссылка
 * на состояние воспроизводима через ?state=<key>. На телефоне панель
 * стоит в потоке, чтобы не перекрывать карточки фиксированной плашкой.
 */
export function DemoStateSwitcher({
  stage,
  onChange,
  variant = 'floating',
}: DemoStateSwitcherProps) {
  if (variant === 'inline') {
    return (
      <section className="rounded-card border border-dashed border-line-strong bg-surface p-4">
        <label className="block text-sm font-semibold text-ink" htmlFor="demo-state">
          Демо: состояние заявки
        </label>
        <p className="mt-1 text-sm text-muted">
          Для проверки интерфейса. Меняется только статусная модель, данные заявки остаются теми же.
        </p>
        <select
          id="demo-state"
          value={stage}
          onChange={(event) => {
            const next = event.target.value;

            if (isOrderStageKey(next)) {
              onChange(next);
            }
          }}
          className="mt-2 min-h-11 w-full rounded-control border border-line bg-surface px-3 text-sm text-ink"
        >
          {DEMO_STATE_GROUPS.map((group) => (
            <optgroup key={group.title} label={group.title}>
              {group.keys.map((key) => (
                <option key={key} value={key}>
                  {getStateLabel(key)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </section>
    );
  }

  return (
    <div className="fixed right-4 bottom-4 z-30 hidden md:block">
      <details className="group w-64 rounded-card border border-line bg-surface/95 shadow-lg backdrop-blur">
        <summary
          className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-sm font-medium text-ink"
          data-testid="demo-switcher"
        >
          <span className="text-muted">Демо:</span>
          <span>{getStateLabel(stage)}</span>
          <svg
            viewBox="0 0 16 16"
            className="size-3.5 text-muted transition-transform group-open:rotate-180"
            aria-hidden="true"
            fill="none"
          >
            <path
              d="M4 6.5L8 10l4-3.5"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </summary>

        <div className="border-t border-line p-1.5">
          <p className="px-2 py-1.5 text-sm text-muted">
            Состояние меняет только статусную модель: данные заявки остаются теми же.
          </p>
          {DEMO_STATE_GROUPS.map((group) => (
            <div key={group.title} className="mt-1 first:mt-0">
              <p className="px-2 pt-1 text-sm font-medium tracking-wide text-muted uppercase">
                {group.title}
              </p>
              <ul>
                {group.keys.map((key) => (
                  <li key={key}>
                    <button
                      type="button"
                      onClick={() => onChange(key as DemoStateKey)}
                      aria-pressed={key === stage}
                      className={`flex min-h-11 w-full items-center rounded-control px-2 text-left text-sm ${
                        key === stage
                          ? 'bg-accent-soft font-semibold text-accent-ink'
                          : 'text-ink-soft hover:bg-surface-sunken'
                      }`}
                    >
                      {getStateLabel(key)}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
