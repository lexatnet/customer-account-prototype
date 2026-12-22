/**
 * Демо-слой: в статике нет сервера, поэтому «состояние заявки» выбирает, какой
 * файл-ответ запросить. Настоящий API это не меняет: там состояние приходит
 * само, а `?state=` остаётся только демо-рычагом.
 */
import type { OrderStageKey } from '../domain/status';

export const DEMO_STATE_KEYS = [
  'received',
  'sourcing',
  'awaiting_approval',
  'awaiting_approval_mixed',
  'proposal_ready',
  'proposal_ready_approved',
  'proposal_ready_mixed_approved',
  'proposal_ready_mixed_declined',
  'paid_preparing',
  'shipped',
  'cancelled',
  /*
   * Демо-ключ, а не этап: тот же proposal_ready, но позиция исключена по
   * решению покупателя, а не потому что товар и замена не нашлись.
   */
  'proposal_ready_declined',
] as const;

export type DemoStateKey = (typeof DEMO_STATE_KEYS)[number];

/**
 * Группы для переключателя: состояния подряд читаются как список
 * равноправных вариантов, а покупатель проходит по ним по порядку.
 */
export const DEMO_STATE_GROUPS: ReadonlyArray<{
  title: string;
  keys: readonly DemoStateKey[];
}> = [
  { title: 'В работе', keys: ['received', 'sourcing'] },
  { title: 'Согласование', keys: ['awaiting_approval', 'awaiting_approval_mixed'] },
  {
    title: 'Предложение',
    keys: [
      'proposal_ready',
      'proposal_ready_approved',
      'proposal_ready_mixed_approved',
      'proposal_ready_mixed_declined',
      'proposal_ready_declined',
    ],
  },
  { title: 'Завершено', keys: ['paid_preparing', 'shipped', 'cancelled'] },
];

/** У демо-ключей вне контракта этап берётся из ближайшего настоящего состояния. */
const DEMO_STAGE_FALLBACK: Partial<Record<DemoStateKey, OrderStageKey>> = {
  awaiting_approval_mixed: 'awaiting_approval',
  proposal_ready_declined: 'proposal_ready',
  proposal_ready_mixed_approved: 'proposal_ready',
  proposal_ready_mixed_declined: 'proposal_ready',
};

/** Этап заявки для демо-ключа: у смешанных веток он тот же, что у родителя. */
export function demoStateStageKey(state: DemoStateKey): OrderStageKey {
  return DEMO_STAGE_FALLBACK[state] ?? (state as OrderStageKey);
}

/** Куда ведёт решение по замене: у смешанного согласования свои счета. */
export function demoDecisionState(
  state: DemoStateKey,
  decision: 'approve' | 'exclude',
): DemoStateKey {
  const mixed = state === 'awaiting_approval_mixed';

  if (decision === 'approve') {
    return mixed ? 'proposal_ready_mixed_approved' : 'proposal_ready_approved';
  }

  return mixed ? 'proposal_ready_mixed_declined' : 'proposal_ready_declined';
}

export const DEFAULT_DEMO_STATE: DemoStateKey = 'proposal_ready';

export function isDemoStateKey(value: string | null | undefined): value is DemoStateKey {
  return DEMO_STATE_KEYS.includes(value as DemoStateKey);
}

/**
 * Путь относительный (без ведущего слэша): базу подставляет транспорт, чтобы
 * демо работало и в корне, и под подкаталогом GitHub Pages.
 */
export function demoOrderPath(number: string, state: DemoStateKey): string {
  const suffix = state === DEFAULT_DEMO_STATE ? '' : `.${state}`;

  return `api/v1/orders/${number}${suffix}.json`;
}

/**
 * Демо-режимы сети: на статике трудно показать загрузку и ошибку, а без них
 * не видно, что страница умеет себя вести. `?api=slow` — ответ через 1,2 с,
 * `?api=fail` — запрос падает как при обрыве связи, `?api=flaky` — падает
 * только первый запрос, чтобы кнопка «Повторить» действительно что-то чинила.
 */
export type DemoNetworkMode = 'normal' | 'slow' | 'fail' | 'flaky';

export function parseDemoNetworkMode(value: string | null | undefined): DemoNetworkMode {
  return value === 'slow' || value === 'fail' || value === 'flaky' ? value : 'normal';
}

function abortableSleep(ms: number, signal: AbortSignal | null | undefined): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);

    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new DOMException('Отменено', 'AbortError'));
      },
      { once: true },
    );
  });
}

/** Обёртка над `fetch` для демо: не трогает ни транспорт, ни тесты. */
export function withDemoNetwork(
  mode: DemoNetworkMode,
  baseFetch: typeof fetch,
  delayMs = 1200,
): typeof fetch {
  if (mode === 'normal') {
    return baseFetch;
  }

  let failedOnce = false;

  return async (input, init) => {
    if (mode === 'fail' || (mode === 'flaky' && !failedOnce)) {
      failedOnce = true;
      throw new TypeError('Failed to fetch');
    }

    if (mode === 'slow') {
      await abortableSleep(delayMs, init?.signal);
    }

    return baseFetch(input, init);
  };
}
