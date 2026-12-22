import type { PaymentStatus } from '../types/order';

/** Этапы обработки заявки: линейная цепочка, которую видит покупатель. */
export type ProcessingStageKey =
  'received' | 'sourcing' | 'proposal_ready' | 'paid_preparing' | 'shipped';

/** Состояния вне цепочки: заявка либо ждёт ответа покупателя, либо остановлена. */
export type OffChainStageKey = 'needs_clarification' | 'cancelled';

export type OrderStageKey = ProcessingStageKey | OffChainStageKey;

export interface StageDescriptor {
  key: ProcessingStageKey;
  /** Короткая подпись в степпере. */
  label: string;
  /** Заголовок текущего состояния. */
  title: string;
  /** Что происходит прямо сейчас. */
  description: string;
  /** Что будет дальше — снимает вопрос «сколько ещё ждать». */
  nextHint: string;
}

export interface OffChainDescriptor {
  key: OffChainStageKey;
  title: string;
  description: string;
  nextHint: string;
}

export const ORDER_STAGES: readonly StageDescriptor[] = [
  {
    key: 'received',
    label: 'Получена',
    title: 'Заявка получена',
    description: 'Мы получили заявку и проверяем состав.',
    nextHint: 'Дальше подберём товары у поставщиков.',
  },
  {
    key: 'sourcing',
    label: 'Подбор',
    title: 'Подбираем товары',
    description: 'Ищем позиции у поставщиков и сверяем характеристики.',
    nextHint: 'Дальше пришлём предложение и счёт.',
  },
  {
    key: 'proposal_ready',
    label: 'Оплата',
    title: 'Счёт готов, ждём оплату',
    description: 'Подобрано 9 из 10 позиций, счёт сформирован.',
    nextHint: 'После оплаты соберём заказ и передадим в доставку.',
  },
  {
    key: 'paid_preparing',
    label: 'Сборка',
    title: 'Готовим отгрузку',
    description: 'Оплата получена, собираем заказ на складе.',
    nextHint: 'Дальше передадим заказ в доставку.',
  },
  {
    key: 'shipped',
    label: 'Отгружено',
    title: 'Заказ отгружен',
    description: 'Заказ передан в доставку.',
    nextHint: 'Доставка по адресу, указанному в заявке.',
  },
];

export const OFF_CHAIN_STAGES: readonly OffChainDescriptor[] = [
  {
    key: 'needs_clarification',
    title: 'Нужно уточнение',
    description: 'По одной позиции нужно ваше решение, чтобы мы продолжили подбор.',
    nextHint: 'Ответьте на вопрос — вернёмся к подбору.',
  },
  {
    key: 'cancelled',
    title: 'Заявка отменена',
    description: 'Обработка заявки остановлена.',
    nextHint: 'Если заявка нужна снова, оформите новую.',
  },
];

export const ORDER_STAGE_KEYS: readonly OrderStageKey[] = [
  ...ORDER_STAGES.map((stage) => stage.key),
  ...OFF_CHAIN_STAGES.map((stage) => stage.key),
];

/** Состояние, которое видит покупатель по умолчанию: счёт готов и ждёт оплаты. */
export const DEFAULT_STAGE: OrderStageKey = 'proposal_ready';

const STAGE_INDEX = new Map<ProcessingStageKey, number>(
  ORDER_STAGES.map((stage, index) => [stage.key, index]),
);

export function isOrderStageKey(value: string): value is OrderStageKey {
  return (ORDER_STAGE_KEYS as readonly string[]).includes(value);
}

/** Разбор состояния из строки (URL, демо-переключатель); мусор отбрасывается. */
export function parseOrderStage(value: string | null | undefined): OrderStageKey | null {
  if (!value) {
    return null;
  }

  return isOrderStageKey(value) ? value : null;
}

export function isProcessingStage(key: OrderStageKey): key is ProcessingStageKey {
  return STAGE_INDEX.has(key as ProcessingStageKey);
}

/** Позиция этапа в цепочке; для состояний вне цепочки — null. */
export function getStageIndex(key: OrderStageKey): number | null {
  const index = STAGE_INDEX.get(key as ProcessingStageKey);

  return index === undefined ? null : index;
}

export function getStage(key: OrderStageKey): StageDescriptor | null {
  return ORDER_STAGES.find((stage) => stage.key === key) ?? null;
}

export function getOffChainStage(key: OrderStageKey): OffChainDescriptor | null {
  return OFF_CHAIN_STAGES.find((stage) => stage.key === key) ?? null;
}

/** Ждём ли действия покупателя: оплату готового предложения или уточнение. */
export function isActionRequired(key: OrderStageKey): boolean {
  return key === 'proposal_ready' || key === 'needs_clarification';
}

export function getNextStepText(key: OrderStageKey): string {
  const stage = getStage(key);

  if (stage) {
    return stage.nextHint;
  }

  return getOffChainStage(key)?.nextHint ?? '';
}

export function getPaymentLabel(paymentStatus: PaymentStatus): string {
  return paymentStatus === 'paid' ? 'Оплачен' : 'Не оплачен';
}

export function getStateTitle(key: OrderStageKey): string {
  return getStage(key)?.title ?? getOffChainStage(key)?.title ?? 'Статус заявки';
}

export function getStateDescription(key: OrderStageKey): string {
  return getStage(key)?.description ?? getOffChainStage(key)?.description ?? '';
}

/** Короткая подпись состояния для демо-переключателя и служебных подписей. */
export function getStateLabel(key: OrderStageKey): string {
  return getStage(key)?.label ?? getOffChainStage(key)?.title ?? key;
}

/** Этапы, на которых счёт уже сформирован и доступен покупателю. */
export const INVOICE_AVAILABLE_STAGES: readonly OrderStageKey[] = [
  'proposal_ready',
  'paid_preparing',
  'shipped',
];

export function isInvoiceAvailable(key: OrderStageKey): boolean {
  return INVOICE_AVAILABLE_STAGES.includes(key);
}

/**
 * Оплата — отдельная ось, но она не может противоречить этапу: на сборке
 * и отгрузке заявка оплачена по определению.
 */
export function getPaymentStatusForStage(stage: OrderStageKey, base: PaymentStatus): PaymentStatus {
  return stage === 'paid_preparing' || stage === 'shipped' ? 'paid' : base;
}

/**
 * Где цепочка встала на паузу. Уточнение возникает в подборе: по одной
 * позиции нужно решение покупателя, остальные уже подобраны.
 */
export function getPausedAt(key: OrderStageKey): ProcessingStageKey | null {
  return key === 'needs_clarification' ? 'sourcing' : null;
}

/** Отменённая заявка цепочку не проходит: показывать её — обещать продолжение. */
export function isChainStopped(key: OrderStageKey): boolean {
  return key === 'cancelled';
}
