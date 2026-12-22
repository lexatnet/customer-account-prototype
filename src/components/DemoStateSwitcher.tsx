import { DEMO_STATE_GROUPS, isDemoStateKey, type DemoStateKey } from '../api/demo';
import { getStateLabel, type OrderStageKey } from '../domain/status';

interface DemoStateSwitcherProps {
  stage: DemoStateKey;
  onChange: (stage: DemoStateKey) => void;
  /** header — селект в шапке; inline — блок в потоке на телефоне. */
  variant?: 'header' | 'inline';
}

interface StateSelectProps {
  id: string;
  stage: DemoStateKey;
  onChange: (stage: DemoStateKey) => void;
  testId: string;
  className: string;
}

const DEMO_STATE_LABELS: Partial<Record<DemoStateKey, string>> = {
  awaiting_approval_mixed: 'Согласование · замена и без аналога',
  proposal_ready_declined: 'Счёт готов · отказ от замены',
  proposal_ready_mixed_approved: 'Счёт готов · замена и без аналога',
  proposal_ready_mixed_declined: 'Счёт готов · отказ и без аналога',
};

function optionLabel(key: DemoStateKey): string {
  return DEMO_STATE_LABELS[key] ?? getStateLabel(key as OrderStageKey);
}

function StateSelect({ id, stage, onChange, testId, className }: StateSelectProps) {
  return (
    <select
      id={id}
      data-testid={testId}
      value={stage}
      onChange={(event) => {
        const next = event.target.value;

        if (isDemoStateKey(next)) {
          onChange(next);
        }
      }}
      className={`min-h-11 rounded-control border border-line bg-surface px-2 text-sm text-ink ${className}`}
    >
      {DEMO_STATE_GROUPS.map((group) => (
        <optgroup key={group.title} label={group.title}>
          {group.keys.map((key) => (
            <option key={key} value={key}>
              {optionLabel(key)}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

/**
 * Панель для проверяющего: все состояния доступны в два клика, ссылка
 * на состояние воспроизводима через ?state=<key>. На десктопе селект стоит
 * в шапке, на телефоне — блоком в начале страницы: фиксированная плашка
 * перекрывала карточки.
 */
export function DemoStateSwitcher({ stage, onChange, variant = 'inline' }: DemoStateSwitcherProps) {
  if (variant === 'header') {
    return (
      <div className="flex shrink-0 items-center gap-3">
        <label htmlFor="demo-state-header" className="text-sm text-muted">
          Демо
        </label>
        <StateSelect
          id="demo-state-header"
          testId="demo-switcher"
          stage={stage}
          onChange={onChange}
          className="w-52 shrink-0 lg:w-56"
        />
        <a
          href="?state=sourcing"
          data-testid="demo-snapshot-link"
          className="text-sm font-medium whitespace-nowrap text-accent-ink underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
        >
          Снимок из задания
        </a>
      </div>
    );
  }

  return (
    <section className="rounded-card border border-dashed border-line-strong bg-surface p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div>
          <label htmlFor="demo-state" className="block text-sm font-semibold text-ink">
            Демо: состояние заявки
          </label>
          <p className="mt-1 text-sm text-muted">
            Для проверки: меняется демо-состояние и файл ответа; данные учебные.
          </p>
        </div>
        <StateSelect
          id="demo-state"
          testId="demo-switcher-inline"
          stage={stage}
          onChange={onChange}
          className="w-full sm:w-64"
        />
      </div>
      <a
        href="?state=sourcing"
        data-testid="demo-snapshot-link-inline"
        className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-accent-ink underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
      >
        Снимок из задания — состояние подбора
      </a>
    </section>
  );
}
