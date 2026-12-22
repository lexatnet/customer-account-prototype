/**
 * Демо-слой: в статике нет сервера, поэтому «состояние заявки» выбирает, какой
 * файл-ответ запросить. Настоящий API это не меняет: там состояние приходит
 * само, а `?state=` остаётся только демо-рычагом.
 */

export const DEMO_STATE_KEYS = [
  'received',
  'sourcing',
  'proposal_ready',
  'paid_preparing',
  'shipped',
  'needs_clarification',
  'cancelled',
] as const;

export type DemoStateKey = (typeof DEMO_STATE_KEYS)[number];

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
