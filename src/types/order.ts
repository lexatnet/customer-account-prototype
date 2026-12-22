export type PaymentStatus = 'unpaid' | 'paid';

export interface DeliveryEta {
  minDays: number;
  maxDays: number;
}

interface OrderItemBase {
  id: number;
  /** Название, которое указал покупатель. */
  clientName: string;
  quantity: number;
  unit: string;
}

/** Позиция попала в предложение: есть поставщик, цена и срок. */
export interface MatchedOrderItem extends OrderItemBase {
  status: 'matched';
  supplierName: string;
  supplierSku: string;
  unitPriceKopecks: number;
  lineTotalKopecks: number;
  eta: DeliveryEta;
}

/** Позицию ещё подбираем: цены и срока нет, и взять их неоткуда. */
export interface SourcingOrderItem extends OrderItemBase {
  status: 'sourcing';
}

/**
 * Точного совпадения нет, но есть замена: предложение известно целиком,
 * решение за покупателем. В счёт и в итог такая позиция не входит, пока её
 * не согласовали.
 */
export interface SubstitutionOrderItem extends OrderItemBase {
  status: 'substitution';
  supplierName: string;
  supplierSku: string;
  unitPriceKopecks: number;
  lineTotalKopecks: number;
  eta: DeliveryEta;
  reasonCode: string;
}

/** Позиция не вошла в заказ; причина — машинным кодом. */
export interface ExcludedOrderItem extends OrderItemBase {
  status: 'excluded';
  reasonCode: string;
}

/**
 * Позиция — размеченное объединение, а не набор nullable-полей: цену нельзя
 * прочитать у неподобранной позиции, не сузив тип. То же решение, что в
 * контракте, держится до самых компонентов.
 */
export type OrderItem =
  MatchedOrderItem | SourcingOrderItem | SubstitutionOrderItem | ExcludedOrderItem;

export interface Payer {
  name: string;
  inn: string;
  kpp: string;
  address: string;
  email: string;
}

export interface Invoice {
  number: string;
  /** Путь относительно базы сборки: на Pages приложение живёт в подкаталоге. */
  downloadUrl: string;
  training: boolean;
  /** Сумма, напечатанная в документе: не пересчитывается из строк. */
  totalKopecks: number;
}

/** Итоги, как их заявил сервер: с ними сверяется сумма строк. */
export interface DeclaredTotals {
  matchedCount: number;
  totalCount: number;
  matchedAmountKopecks: number;
}

export interface Order {
  number: string;
  /** Машинный ключ этапа от сервера: словарь и формулировки живут в UI. */
  statusKey: string;
  requiresAction: boolean;
  /** Позиции, по которым сервер ждёт решения покупателя (из `status.reason`). */
  actionItemIds: number[];
  paymentStatus: PaymentStatus;
  items: OrderItem[];
  declaredTotals: DeclaredTotals;
  payer: Payer;
  /** Счёт появляется только вместе с предложением, до этого его нет. */
  invoice: Invoice | null;
  /** Пометка о характере данных (учебные, вымышленные) — из `meta` ответа. */
  notice: string;
}
