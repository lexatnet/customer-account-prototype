import type { ApiError } from './contract';
import type { OrderResponse, OrderItemResponse } from './contract';
import type { Invoice, Order, OrderItem } from '../types/order';

/**
 * Маппер провод → домен. Здесь заканчивается контракт сервера и начинается
 * модель интерфейса: конверт разворачивается, деньги становятся целыми
 * копейками, `state` позиции остаётся размеченным объединением, а незнакомый
 * этап заявки не ломает страницу — UI покажет безопасный вариант.
 *
 * Валюту проверять не нужно: схема принимает только RUB, иначе ответ уже
 * отклонён как `invalid_response`.
 */
export function toOrder(response: OrderResponse): Order {
  const { data, meta } = response;

  return {
    number: data.number,
    statusKey: data.status.key,
    requiresAction: data.status.requiresAction,
    actionItemIds: data.status.reason?.itemIds ?? [],
    paymentStatus: data.payment.status,
    items: data.items.map(toItem),
    declaredTotals: {
      matchedCount: data.totals.matchedCount,
      totalCount: data.totals.totalCount,
      matchedAmountKopecks: data.totals.matchedAmount.amount,
    },
    payer: {
      name: data.customer.name,
      inn: data.customer.inn,
      kpp: data.customer.kpp,
      address: data.customer.address,
      email: data.customer.email,
    },
    invoice: data.invoice === null ? null : toInvoice(data.invoice),
    notice: meta.notice,
  };
}

function toInvoice(invoice: NonNullable<OrderResponse['data']['invoice']>): Invoice {
  return {
    number: invoice.number,
    downloadUrl: invoice.downloadUrl,
    training: invoice.training,
  };
}

function toItem(item: OrderItemResponse): OrderItem {
  const base = {
    id: item.id,
    clientName: item.requested.name,
    quantity: item.requested.quantity,
    unit: item.requested.unit,
  };

  switch (item.state) {
    case 'matched':
      return {
        ...base,
        status: 'matched',
        supplierName: item.offer.supplier.name,
        supplierSku: item.offer.supplier.sku,
        unitPriceKopecks: item.offer.unitPrice.amount,
        lineTotalKopecks: item.offer.lineTotal.amount,
        eta: item.offer.eta,
      };
    case 'substitution':
      return {
        ...base,
        status: 'substitution',
        supplierName: item.offer.supplier.name,
        supplierSku: item.offer.supplier.sku,
        unitPriceKopecks: item.offer.unitPrice.amount,
        lineTotalKopecks: item.offer.lineTotal.amount,
        eta: item.offer.eta,
        reasonCode: item.reason?.code ?? 'not_exact_match',
      };
    case 'excluded':
      return {
        ...base,
        status: 'excluded',
        reasonCode: item.reason?.code ?? 'unknown',
      };
    default:
      return { ...base, status: 'sourcing' };
  }
}

/** Тип ошибки маппера — только для документации вызовов, логика в контракте. */
export type MapperError = ApiError;
