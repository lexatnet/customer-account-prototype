import { z } from 'zod';

/**
 * Контракт API v1 для кабинета покупателя.
 *
 * Схема — единственный источник правды: из неё выводятся типы провода
 * (`z.infer`), ею же проверяется ответ на границе (transport) и мок-файлы
 * (src/api/mocks.test.ts). Данные задания как контракт не годятся: в них нет
 * состояния заявки и оплаты, итоги денормализованы, а цены — `number | null`.
 */

/** Деньги — целые минорные единицы (копейки) плюс валюта: «рублей» в проводе нет. */
export const moneySchema = z.object({
  amount: z.int().nonnegative(),
  currency: z.literal('RUB'),
});

export type Money = z.infer<typeof moneySchema>;

/** Позиция, как её запросил покупатель: она есть всегда, даже пока нет предложения. */
export const requestedItemSchema = z.object({
  name: z.string().min(1),
  quantity: z.int().positive(),
  unit: z.string().min(1),
});

/** Предложение поставщика существует только у подобранной позиции. */
export const offerSchema = z.object({
  supplier: z.object({
    name: z.string().min(1),
    sku: z.string().min(1),
  }),
  unitPrice: moneySchema,
  lineTotal: moneySchema,
  eta: z
    .object({
      minDays: z.int().nonnegative(),
      maxDays: z.int().nonnegative(),
    })
    .refine((value) => value.maxDays >= value.minDays, {
      message: 'maxDays не может быть меньше minDays',
    }),
});

export type Offer = z.infer<typeof offerSchema>;

/**
 * Позиция — размеченное объединение: цену нельзя прочитать у неподобранной
 * позиции, не сузив тип. В данных задания это был `unitPriceKopecks: number | null`.
 */
export const orderItemSchema = z.discriminatedUnion('state', [
  z.object({
    id: z.int().positive(),
    requested: requestedItemSchema,
    state: z.literal('matched'),
    offer: offerSchema,
  }),
  /**
   * Предложения пока нет. Это не «идёт подбор»: слова задаёт статус заявки —
   * в `received` подбор ещё не начался, в `sourcing` идёт, в `cancelled`
   * остановлен и не продолжится.
   */
  z.object({
    id: z.int().positive(),
    requested: requestedItemSchema,
    state: z.literal('sourcing'),
  }),
  /**
   * Точного совпадения нет, но есть замена — её нужно согласовать с покупателем.
   * Предложение показываем полностью: согласовывать можно только то, что видно.
   */
  z.object({
    id: z.int().positive(),
    requested: requestedItemSchema,
    state: z.literal('substitution'),
    offer: offerSchema,
    reason: z.object({ code: z.string().min(1) }).nullish(),
  }),
  /**
   * Позиция не вошла в заказ: подобрать не удалось или покупатель отказался.
   * Причина — машинным кодом, текст собирает клиент, как и у состояния заявки.
   */
  z.object({
    id: z.int().positive(),
    requested: requestedItemSchema,
    state: z.literal('excluded'),
    reason: z.object({ code: z.string().min(1) }).nullish(),
  }),
]);

export type OrderItemResponse = z.infer<typeof orderItemSchema>;

/**
 * Состояние процесса — факт сервера, но только машинным ключом: формулировки
 * живут в клиенте (`src/domain/status.ts`), иначе правка словаря ломает контракт.
 * `key` намеренно не enum: сервер может добавить этап, а клиент обязан показать
 * безопасный fallback вместо ошибки разбора.
 */
export const orderStatusSchema = z.object({
  key: z.string().min(1),
  requiresAction: z.boolean(),
  reason: z
    .object({
      code: z.string().min(1),
      itemIds: z.array(z.int().positive()),
    })
    .nullish(),
});

export type OrderStatus = z.infer<typeof orderStatusSchema>;

export const totalsSchema = z.object({
  matchedCount: z.int().nonnegative(),
  totalCount: z.int().nonnegative(),
  matchedAmount: moneySchema,
});

export const invoiceSchema = z.object({
  number: z.string().min(1),
  downloadUrl: z.string().min(1),
  training: z.boolean(),
  /** Сумма документа: счёт — снимок, и его итог не обязан совпадать с текущими строками. */
  total: moneySchema,
});

export const customerSchema = z.object({
  name: z.string().min(1),
  inn: z.string().min(1),
  kpp: z.string().min(1),
  address: z.string().min(1),
  email: z.email(),
});

export const orderSchema = z.object({
  id: z.string().min(1),
  number: z.string().min(1),
  status: orderStatusSchema,
  payment: z.object({ status: z.enum(['unpaid', 'paid']) }),
  totals: totalsSchema,
  items: z.array(orderItemSchema),
  /** Счёт существует только с этапа «Счёт готов»: до этого его нет, а не «пустой». */
  invoice: invoiceSchema.nullable(),
  customer: customerSchema,
  links: z.object({ self: z.string().min(1) }),
});

export type OrderResponseData = z.infer<typeof orderSchema>;

/** Метаданные о данных, а не о заявке: демо-пометки не должны жить в реквизитах. */
export const metaSchema = z.object({
  apiVersion: z.literal('1'),
  demo: z.boolean(),
  notice: z.string().min(1),
});

export const orderResponseSchema = z.object({
  data: orderSchema,
  meta: metaSchema,
});

export type OrderResponse = z.infer<typeof orderResponseSchema>;

/** Тело ошибки: код стабильный, текст — для человека, `requestId` — для разбора инцидента. */
export const apiErrorBodySchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
    requestId: z.string().min(1).nullish(),
  }),
});

export type ApiErrorBody = z.infer<typeof apiErrorBodySchema>;

/** Коды ошибок контракта: транспорт и парсер используют только их. */
export const KNOWN_ERROR_CODES = [
  'order_not_found',
  'internal',
  'invalid_response',
  'network',
  'timeout',
] as const;

export type ApiErrorCode = (typeof KNOWN_ERROR_CODES)[number];

export interface ApiErrorInit {
  code: ApiErrorCode;
  message: string;
  status?: number;
  issues?: string[];
  cause?: unknown;
}

/** Одна ошибка на все слои: транспорт кладёт сюда HTTP-статус, парсер — пути полей. */
export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number | undefined;
  readonly issues: string[] | undefined;

  constructor({ code, message, status, issues, cause }: ApiErrorInit) {
    super(message, { cause });
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.issues = issues;
  }
}

/** Пути до полей — чтобы тест и панель ошибки говорили, где именно контракт нарушен. */
export function formatIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const path = issue.path.map(String).join('.');

    return path === '' ? issue.message : `${path}: ${issue.message}`;
  });
}
