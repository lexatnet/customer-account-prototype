import type { PaymentStatus } from '../types/order';

/** Этапы обработки заявки: линейная цепочка, которую видит покупатель. */
export type ProcessingStageKey =
  'received' | 'sourcing' | 'proposal_ready' | 'paid_preparing' | 'shipped';

/** Состояния вне цепочки: ждём решения покупателя или заявка остановлена. */
export type OffChainStageKey = 'awaiting_approval' | 'cancelled';

/**
 * Состояние, которое встаёт на этап «Оплата», но с другим составом заказа:
 * замена согласована, в счёте десять позиций.
 */
export type ProposalVariantKey = 'proposal_ready_approved';

export type OrderStageKey = ProcessingStageKey | OffChainStageKey | ProposalVariantKey;

export interface StageDescriptor {
  key: ProcessingStageKey;
  /** Короткая подпись в степпере. */
  label: string;
}

export interface OffChainDescriptor {
  key: OffChainStageKey;
  title: string;
  description: string;
  nextHint: string;
}

/** Цепочка: подписи шагов. Тексты состояний живут отдельно — их девять. */
export const ORDER_STAGES: readonly StageDescriptor[] = [
  { key: 'received', label: 'Получена' },
  { key: 'sourcing', label: 'Подбор' },
  { key: 'proposal_ready', label: 'Оплата' },
  { key: 'paid_preparing', label: 'Сборка' },
  { key: 'shipped', label: 'Отгружено' },
];

interface StateText {
  /** Подпись в демо-переключателе и служебных местах. */
  label: string;
  title: string;
  description: string;
  nextHint: string;
}

const STATE_TEXTS: Record<OrderStageKey, StateText> = {
  received: {
    label: 'Заявка получена',
    title: 'Заявка получена',
    description: 'Мы получили заявку и проверяем состав.',
    nextHint: 'подберём товары у поставщиков.',
  },
  sourcing: {
    label: 'Подбираем товары',
    title: 'Подбираем товары',
    description: 'Девять позиций из десяти подобраны, по последней ищем поставщика.',
    nextHint: 'пришлём предложение и счёт.',
  },
  proposal_ready: {
    label: 'Счёт готов',
    title: 'Счёт готов, ждём оплату',
    description: 'Девять позиций подобраны, десятая не вошла в заказ — счёт на девять позиций.',
    nextHint: 'После оплаты соберём заказ и передадим в доставку.',
  },
  awaiting_approval: {
    label: 'Согласование замены',
    title: 'Согласование замены',
    description: 'По десятой позиции точного совпадения нет — предлагаем аналог.',
    nextHint: 'Согласуйте замену или исключите позицию.',
  },
  proposal_ready_approved: {
    label: 'Счёт готов · замена принята',
    title: 'Счёт готов, ждём оплату',
    description: 'Замена согласована: в заказе десять позиций, счёт перевыставлен.',
    nextHint: 'После оплаты соберём заказ и передадим в доставку.',
  },
  paid_preparing: {
    label: 'Готовим отгрузку',
    title: 'Готовим отгрузку',
    description: 'Оплата получена, собираем заказ на складе.',
    nextHint: 'передадим заказ в доставку.',
  },
  shipped: {
    label: 'Заказ отгружен',
    title: 'Заказ отгружен',
    description: 'Заказ передан в доставку.',
    nextHint: 'доставка по адресу, указанному в заявке.',
  },
  cancelled: {
    label: 'Заявка отменена',
    title: 'Заявка отменена',
    description: 'Обработка заявки остановлена: подбор не продолжается.',
    nextHint: 'Если заявка нужна снова, оформите новую.',
  },
};

export const OFF_CHAIN_STAGES: readonly OffChainDescriptor[] = [
  {
    key: 'awaiting_approval',
    title: STATE_TEXTS.awaiting_approval.title,
    description: STATE_TEXTS.awaiting_approval.description,
    nextHint: STATE_TEXTS.awaiting_approval.nextHint,
  },
  {
    key: 'cancelled',
    title: STATE_TEXTS.cancelled.title,
    description: STATE_TEXTS.cancelled.description,
    nextHint: STATE_TEXTS.cancelled.nextHint,
  },
];

export const ORDER_STAGE_KEYS: readonly OrderStageKey[] = [
  'received',
  'sourcing',
  'proposal_ready',
  'awaiting_approval',
  'proposal_ready_approved',
  'paid_preparing',
  'shipped',
  'cancelled',
];

/** Состояние, которое видит покупатель по умолчанию: счёт готов и ждёт оплаты. */
export const DEFAULT_STAGE: OrderStageKey = 'proposal_ready';

/** На какой шаг цепочки встаёт состояние; у отменённой заявки шага нет. */
const CHAIN_OF: Record<OrderStageKey, ProcessingStageKey | null> = {
  received: 'received',
  sourcing: 'sourcing',
  proposal_ready: 'proposal_ready',
  proposal_ready_approved: 'proposal_ready',
  awaiting_approval: 'sourcing',
  paid_preparing: 'paid_preparing',
  shipped: 'shipped',
  cancelled: null,
};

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

/** Позиция этапа в цепочке; для состояний вне цепочки — null. */
export function getStageIndex(key: OrderStageKey): number | null {
  const chain = CHAIN_OF[key];

  if (chain === null) {
    return null;
  }

  return STAGE_INDEX.get(chain) ?? null;
}

export function getStage(key: OrderStageKey): StageDescriptor | null {
  const chain = CHAIN_OF[key];

  return ORDER_STAGES.find((stage) => stage.key === chain) ?? null;
}

export function getOffChainStage(key: OrderStageKey): OffChainDescriptor | null {
  return OFF_CHAIN_STAGES.find((stage) => stage.key === key) ?? null;
}

export function getNextStepText(key: OrderStageKey): string {
  return STATE_TEXTS[key].nextHint;
}

export function getPaymentLabel(paymentStatus: PaymentStatus): string {
  return paymentStatus === 'paid' ? 'Оплачен' : 'Не оплачен';
}

export function getStateTitle(key: OrderStageKey): string {
  return STATE_TEXTS[key].title;
}

export function getStateDescription(key: OrderStageKey): string {
  return STATE_TEXTS[key].description;
}

/** Короткая подпись состояния для демо-переключателя и служебных подписей. */
export function getStateLabel(key: OrderStageKey): string {
  return STATE_TEXTS[key].label;
}

/**
 * Где цепочка встала на паузу. Согласование возникает в подборе: по десятой
 * позиции нужно решение покупателя, остальные уже подобраны.
 */
export function getPausedAt(key: OrderStageKey): ProcessingStageKey | null {
  return key === 'awaiting_approval' ? 'sourcing' : null;
}

/** Отменённая заявка цепочку не проходит: показывать её — обещать продолжение. */
export function isChainStopped(key: OrderStageKey): boolean {
  return key === 'cancelled';
}
