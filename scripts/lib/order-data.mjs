/**
 * Общая модель демо-заявки для генераторов: моков API и учебного счёта.
 *
 * Один источник — `materials/order.json`. Всё, что добавлено сверх него,
 * помечено здесь: аналог десятой позиции и второй счёт. Числа задания
 * (10 позиций, 9 подобраны, 131 786 ₽) не меняются: аналог появляется только
 * в ветке согласования, а его сумма считается отдельно.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
export const SOURCE = JSON.parse(readFileSync(join(ROOT, 'materials/order.json'), 'utf8'));

/** Позиция, которую не удалось подобрать точно: по ней предлагаем аналог. */
export const SUBSTITUTION_ITEM_ID = 10;

/**
 * Позиция, которую не удалось подобрать ещё до согласования: товара и замены
 * нет, поэтому она сразу исключена, а по десятой замену ещё предлагают.
 */
export const EXCLUDED_BEFORE_APPROVAL_ITEM_ID = 9;

export function money(amount) {
  if (!Number.isInteger(amount) || amount < 0) {
    throw new Error(`сумма должна быть целыми копейками, получено: ${amount}`);
  }

  return { amount, currency: 'RUB' };
}

/** «2-3 рабочих дня после оплаты» → { minDays: 2, maxDays: 3 }. */
export function parseEta(text, itemId) {
  const match = /^(\d+)\s*[-–—]\s*(\d+)\s+рабоч/.exec(String(text ?? ''));

  if (match === null) {
    throw new Error(`позиция ${itemId}: не разобрал срок поставки «${text}»`);
  }

  const [, min, max] = match;

  return { minDays: Number(min), maxDays: Number(max) };
}

/**
 * Аналог для десятой позиции — придуманная демо-сущность (бриф разрешает
 * моковые данные). Цена и срок помечены как учебные вместе с остальной заявкой.
 */
export const SUBSTITUTE_OFFER = {
  supplier: {
    name: 'Тройник ПВХ для наружной канализации DN160/110, 45°',
    sku: 'DEMO-010',
  },
  unitPrice: money(430_000),
  lineTotal: money(430_000 * 4),
  eta: { minDays: 3, maxDays: 5 },
};

function toSourceItem(item) {
  const requested = {
    name: item.clientName,
    quantity: item.quantity,
    unit: item.unit,
  };

  if (item.status !== 'matched') {
    return { id: item.id, requested, state: 'sourcing' };
  }

  if (item.supplierName === null || item.supplierSku === null) {
    throw new Error(`позиция ${item.id}: подобранной позиции нужен поставщик`);
  }

  return {
    id: item.id,
    requested,
    state: 'matched',
    offer: {
      supplier: { name: item.supplierName, sku: item.supplierSku },
      unitPrice: money(item.unitPriceKopecks),
      lineTotal: money(item.lineTotalKopecks),
      eta: parseEta(item.shippingEta, item.id),
    },
  };
}

export const SOURCE_ITEMS = SOURCE.items.map(toSourceItem);
export const MATCHED_SOURCE_ITEMS = SOURCE_ITEMS.filter((item) => item.state === 'matched');

if (SOURCE_ITEMS.length !== SOURCE.totalCount) {
  throw new Error(
    `всего ${SOURCE_ITEMS.length} позиций, а в данных задания totalCount = ${SOURCE.totalCount}`,
  );
}

export function sumLines(items) {
  return items.reduce((sum, item) => sum + item.offer.lineTotal.amount, 0);
}

export const BASE_AMOUNT = sumLines(MATCHED_SOURCE_ITEMS);

if (BASE_AMOUNT !== SOURCE.totalKopecks) {
  throw new Error(
    `сумма подобранных позиций ${BASE_AMOUNT} не сходится с totalKopecks ${SOURCE.totalKopecks}`,
  );
}

/** Второй счёт: замена согласована, в заказе десять позиций. */
export const APPROVED_AMOUNT = BASE_AMOUNT + SUBSTITUTE_OFFER.lineTotal.amount;

const EXCLUDED_BEFORE_APPROVAL = MATCHED_SOURCE_ITEMS.find(
  (item) => item.id === EXCLUDED_BEFORE_APPROVAL_ITEM_ID,
);

if (EXCLUDED_BEFORE_APPROVAL === undefined) {
  throw new Error(`в данных задания нет позиции ${EXCLUDED_BEFORE_APPROVAL_ITEM_ID}`);
}

/** Смешанный случай: девятой позиции нет, десятую согласовали или отклонили. */
export const MIXED_DECLINED_AMOUNT = BASE_AMOUNT - EXCLUDED_BEFORE_APPROVAL.offer.lineTotal.amount;
export const MIXED_APPROVED_AMOUNT = MIXED_DECLINED_AMOUNT + SUBSTITUTE_OFFER.lineTotal.amount;

export const INVOICES = {
  main: {
    number: SOURCE.invoice.number,
    downloadUrl: `/invoice/${SOURCE.invoice.filename}`,
    training: SOURCE.invoice.isTraining,
    total: money(BASE_AMOUNT),
  },
  approved: {
    number: `${SOURCE.invoice.number}-2`,
    downloadUrl: '/invoice/invoice-demo-approved.pdf',
    training: true,
    total: money(APPROVED_AMOUNT),
  },
  mixedApproved: {
    number: `${SOURCE.invoice.number}-3`,
    downloadUrl: '/invoice/invoice-demo-mixed-approved.pdf',
    training: true,
    total: money(MIXED_APPROVED_AMOUNT),
  },
  mixedDeclined: {
    number: `${SOURCE.invoice.number}-4`,
    downloadUrl: '/invoice/invoice-demo-mixed-declined.pdf',
    training: true,
    total: money(MIXED_DECLINED_AMOUNT),
  },
};

/** Сумма счёта по строкам: та же проверка, что ловит расхождение состава и PDF. */
export const INVOICE_AMOUNTS = {
  main: BASE_AMOUNT,
  approved: APPROVED_AMOUNT,
  mixedApproved: MIXED_APPROVED_AMOUNT,
  mixedDeclined: MIXED_DECLINED_AMOUNT,
};

/**
 * Состав позиций по сценарию. `matched` — сколько первых позиций задания
 * подобрано; `tenth` — что происходит с десятой позицией; `excludedBeforeApproval`
 * — позиция, которая не нашлась ещё до согласования и сразу исключена.
 */
export function buildItems({ matched, tenth, excludedBeforeApproval = null }) {
  if (matched > SOURCE.processedCount) {
    throw new Error(
      `подобрано ${matched} позиций, а в данных задания только ${SOURCE.processedCount} подобранных`,
    );
  }

  const matchedIds = new Set(MATCHED_SOURCE_ITEMS.slice(0, matched).map((item) => item.id));

  if (excludedBeforeApproval !== null) {
    if (excludedBeforeApproval === SUBSTITUTION_ITEM_ID) {
      throw new Error('десятую позицию задаёт tenth, а не excludedBeforeApproval');
    }

    if (matchedIds.has(excludedBeforeApproval)) {
      throw new Error(
        `позиция ${excludedBeforeApproval} одновременно подобрана и исключена до согласования`,
      );
    }
  }

  return SOURCE_ITEMS.map((item) => {
    if (item.id === excludedBeforeApproval) {
      return {
        id: item.id,
        requested: item.requested,
        state: 'excluded',
        reason: { code: 'not_sourced' },
      };
    }

    if (item.id === SUBSTITUTION_ITEM_ID) {
      if (tenth === 'matched') {
        return {
          id: item.id,
          requested: item.requested,
          state: 'matched',
          offer: SUBSTITUTE_OFFER,
        };
      }

      if (tenth === 'substitution') {
        return {
          id: item.id,
          requested: item.requested,
          state: 'substitution',
          offer: SUBSTITUTE_OFFER,
          reason: { code: 'not_exact_match' },
        };
      }

      if (tenth === 'excluded') {
        return {
          id: item.id,
          requested: item.requested,
          state: 'excluded',
          reason: { code: 'not_sourced' },
        };
      }

      if (tenth === 'declined') {
        return {
          id: item.id,
          requested: item.requested,
          state: 'excluded',
          reason: { code: 'substitution_declined' },
        };
      }
    }

    return matchedIds.has(item.id)
      ? item
      : { id: item.id, requested: item.requested, state: 'sourcing' };
  });
}

/** Целочисленное форматирование: 14898600 → «148 986,00». */
export function formatRub(kopecks) {
  const rubles = Math.trunc(kopecks / 100);
  const cents = kopecks % 100;
  const grouped = String(rubles).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');

  return `${grouped},${String(cents).padStart(2, '0')}`;
}
