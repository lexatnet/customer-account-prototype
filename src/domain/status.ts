import { formatPositions, pluralRu } from '../lib/plural';
import type { PaymentStatus } from '../types/order';

/** Этапы обработки заявки: линейная цепочка, которую видит покупатель. */
export type ProcessingStageKey =
  'received' | 'sourcing' | 'proposal_ready' | 'paid_preparing' | 'shipped';

/** Состояния вне цепочки: ждём решения покупателя или заявка остановлена. */
export type OffChainStageKey = 'awaiting_approval' | 'cancelled';

/**
 * Состояние, которое встаёт на этап «Оплата», но с другим составом заказа:
 * замена согласована, счёт перевыставлен на все позиции.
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

/** Цепочка: подписи шагов. Тексты состояний живут отдельно — их восемь. */
export const ORDER_STAGES: readonly StageDescriptor[] = [
  { key: 'received', label: 'Получена' },
  { key: 'sourcing', label: 'Подбор' },
  { key: 'proposal_ready', label: 'Оплата' },
  { key: 'paid_preparing', label: 'Сборка' },
  { key: 'shipped', label: 'Отгружено' },
];

/**
 * Цифры заказа, из которых собирается описание состояния. Структурно совпадает
 * с `OrderTotals`, поэтому `getTotals` передаётся как есть: импорт `order.ts`
 * в доменный словарь не нужен.
 */
export interface StatusFacts {
  matchedCount: number;
  totalCount: number;
  sourcingCount: number;
  excludedCount: number;
  substitutionCount: number;
}

/** Набор для статичных внецепочечных панелей: цифрами их текст не пользуется. */
const NO_FACTS: StatusFacts = {
  matchedCount: 0,
  totalCount: 0,
  sourcingCount: 0,
  excludedCount: 0,
  substitutionCount: 0,
};

/** «10 позиций» после «из»: родительный падеж, иначе «из 1 позиция». */
function positionsAfterIz(count: number): string {
  return pluralRu(count, 'позиции', 'позиций', 'позиций');
}

/** Дательный падеж после «по»: «по 1 позиции», «по 2 позициям». */
function positionsBy(count: number): string {
  return pluralRu(count, 'позиции', 'позициям', 'позициям');
}

/**
 * Позиция, по которой не нашлось ни точного товара, ни замены. Общая фраза для
 * описаний подбора и согласования: иначе состояние обещало бы аналог, которого
 * нет.
 */
function noAnalogueClause(count: number): string {
  const subject = count === 1 ? 'она' : 'они';
  const verb = count === 1 ? 'не войдёт' : 'не войдут';

  return `по ${count} ${positionsBy(count)} товар и замену подобрать не удалось — ${subject} ${verb} в заказ`;
}

function sourcingDescription(facts: StatusFacts): string {
  const base = `Подобрано ${facts.matchedCount} из ${facts.totalCount} ${positionsAfterIz(facts.totalCount)}`;
  const tail: string[] = [];

  if (facts.sourcingCount > 0 || facts.excludedCount === 0) {
    tail.push('по остальным ищем поставщика');
  }

  if (facts.excludedCount > 0) {
    tail.push(noAnalogueClause(facts.excludedCount));
  }

  return `${base}, ${tail.join('; ')}.`;
}

interface StateText {
  /** Подпись в демо-переключателе и служебных местах. */
  label: string;
  title: string;
  /** Готовая строка или сборка из фактов заказа. */
  description: string | ((facts: StatusFacts) => string);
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
    description: (facts) =>
      facts.totalCount === 0
        ? 'Подбираем товары у поставщиков, по остальным ищем поставщика.'
        : sourcingDescription(facts),
    nextHint: 'пришлём предложение и счёт.',
  },
  proposal_ready: {
    label: 'Счёт готов',
    title: 'Счёт готов, ждём оплату',
    description: (facts) => {
      if (facts.totalCount === 0) {
        return 'Счёт выставлен по подобранным позициям.';
      }

      const base = `Счёт выставлен на ${facts.matchedCount} из ${facts.totalCount} ${positionsAfterIz(facts.totalCount)}`;
      const excluded =
        facts.excludedCount > 0
          ? `, ${formatPositions(facts.excludedCount)} не ${facts.excludedCount === 1 ? 'вошла' : 'вошли'} в заказ`
          : '';
      const substitution =
        facts.substitutionCount > 0
          ? ` (${formatPositions(facts.substitutionCount)} на согласовании — пока не в счёте)`
          : '';

      return `${base}${excluded}${substitution}.`;
    },
    nextHint: 'После оплаты соберём заказ и передадим в доставку.',
  },
  awaiting_approval: {
    label: 'Согласование замены',
    title: 'Согласование замены',
    description: (facts) => {
      const parts: string[] = [];

      if (facts.substitutionCount > 0) {
        const analogWord = facts.substitutionCount > 1 ? 'аналоги' : 'аналог';

        parts.push(
          `По ${facts.substitutionCount} ${positionsBy(facts.substitutionCount)} точного совпадения нет — предлагаем ${analogWord}.`,
        );
      }

      if (facts.excludedCount > 0) {
        const clause = noAnalogueClause(facts.excludedCount);

        parts.push(`${clause.charAt(0).toUpperCase()}${clause.slice(1)}.`);
      }

      // Нет ни замен, ни исключённых: аналога тоже не нашлось — не обещаем его.
      return parts.length > 0 ? parts.join(' ') : 'Товар и замену подобрать не удалось.';
    },
    nextHint: 'Согласуйте замену или откажитесь от неё.',
  },
  proposal_ready_approved: {
    label: 'Счёт готов · замена принята',
    title: 'Счёт готов, ждём оплату',
    description: (facts) =>
      facts.totalCount === 0
        ? 'Замена согласована, счёт перевыставлен.'
        : `Замена согласована: в заказе ${formatPositions(facts.totalCount)}, счёт перевыставлен.`,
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

/**
 * Внецепочечные панели: описание собирается при обращении, а не копируется на
 * импорте — иначе builder с фактами нельзя было бы положить в словарь.
 */
interface OffChainStage {
  key: OffChainStageKey;
  title: string;
  nextHint: string;
}

const OFF_CHAIN_STAGES: readonly OffChainStage[] = [
  {
    key: 'awaiting_approval',
    title: STATE_TEXTS.awaiting_approval.title,
    nextHint: STATE_TEXTS.awaiting_approval.nextHint,
  },
  {
    key: 'cancelled',
    title: STATE_TEXTS.cancelled.title,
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
  const stage = OFF_CHAIN_STAGES.find((item) => item.key === key);

  if (stage === undefined) {
    return null;
  }

  return {
    key: stage.key,
    title: stage.title,
    description: getStateDescription(stage.key, NO_FACTS),
    nextHint: stage.nextHint,
  };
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

/**
 * Описание состояния. Цифры берутся только из фактов заказа: литерал в словаре
 * разошёлся бы с шапкой и таблицей на первом же заказе другого состава.
 */
export function getStateDescription(key: OrderStageKey, facts: StatusFacts): string {
  const description = STATE_TEXTS[key].description;

  return typeof description === 'string' ? description : description(facts);
}

/** Короткая подпись состояния для демо-переключателя и служебных подписей. */
export function getStateLabel(key: OrderStageKey): string {
  return STATE_TEXTS[key].label;
}

/**
 * Где цепочка встала на паузу. Согласование возникает в подборе: по позициям
 * из `actionItemIds` нужно решение покупателя, остальные уже подобраны.
 */
export function getPausedAt(key: OrderStageKey): ProcessingStageKey | null {
  return key === 'awaiting_approval' ? 'sourcing' : null;
}

/** Отменённая заявка цепочку не проходит: показывать её — обещать продолжение. */
export function isChainStopped(key: OrderStageKey): boolean {
  return key === 'cancelled';
}
