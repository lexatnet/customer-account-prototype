#!/usr/bin/env node
/**
 * Генератор мок-ответов API v1 из данных задания.
 *
 * Данные задания лежат в materials/order.json и не являются контрактом:
 * состояния заявки и оплаты в них нет, цены — `number | null`, сроки — строкой.
 * Скрипт переводит их в контракт (см. src/api/contract.ts) и раскладывает по
 * файлам: `?state=` в демо выбирает, какой ответ запросить.
 *
 * Любое расхождение (не разобрал срок, не сходятся суммы, у подобранной
 * позиции нет цены) — падение сборки, а не догадка: мок не должен врать тише,
 * чем настоящий бэкенд.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const OUT_DIR = join(ROOT, 'public/api/v1/orders');
const SOURCE = JSON.parse(readFileSync(join(ROOT, 'materials/order.json'), 'utf8'));

/**
 * Состояния демо. `matched` — сколько позиций к этому моменту подобрано:
 * на «Заявка получена» подбор ещё не начинался, поэтому цен и артикулов быть
 * не может; к «Счёт готов» подобраны все девять из данных задания. Счёт
 * появляется только вместе с предложением.
 */
const STATES = [
  { key: 'received', requiresAction: false, payment: 'unpaid', matched: 0, invoice: false },
  { key: 'sourcing', requiresAction: false, payment: 'unpaid', matched: 5, invoice: false },
  { key: 'proposal_ready', requiresAction: true, payment: 'unpaid', matched: 9, invoice: true },
  { key: 'paid_preparing', requiresAction: false, payment: 'paid', matched: 9, invoice: true },
  // К отгрузке десятая позиция так и не подобрана: она не вошла в заказ, а не
  // «висит в подборе» — иначе «Заказ отгружен» рядом с «в подборе» читается
  // как ошибка данных.
  {
    key: 'shipped',
    requiresAction: false,
    payment: 'paid',
    matched: 9,
    invoice: true,
    excluded: [10],
  },
  {
    key: 'needs_clarification',
    requiresAction: true,
    payment: 'unpaid',
    matched: 9,
    invoice: true,
  },
  { key: 'cancelled', requiresAction: false, payment: 'unpaid', matched: 3, invoice: false },
];

/** Состояние по умолчанию отдаётся по «настоящему» адресу без суффикса. */
const DEFAULT_STATE = 'proposal_ready';

function money(amount) {
  if (!Number.isInteger(amount) || amount < 0) {
    throw new Error(`сумма должна быть целыми копейками, получено: ${amount}`);
  }

  return { amount, currency: 'RUB' };
}

/** «2-3 рабочих дня после оплаты» → { minDays: 2, maxDays: 3 }. */
function parseEta(text, itemId) {
  const match = /^(\d+)\s*[-–—]\s*(\d+)\s+рабоч/.exec(String(text ?? ''));

  if (match === null) {
    throw new Error(`позиция ${itemId}: не разобрал срок поставки «${text}»`);
  }

  const [, min, max] = match;

  return { minDays: Number(min), maxDays: Number(max) };
}

function toItem(item) {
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

const allItems = SOURCE.items.map(toItem);

if (allItems.length !== SOURCE.totalCount) {
  throw new Error(
    `всего ${allItems.length} позиций, а в данных задания totalCount = ${SOURCE.totalCount}`,
  );
}

/** К состоянию «Счёт готов» подобраны все позиции, которые есть в данных задания. */
const fullyMatchedAmount = allItems
  .filter((item) => item.state === 'matched')
  .reduce((sum, item) => sum + item.offer.lineTotal.amount, 0);

if (fullyMatchedAmount !== SOURCE.totalKopecks) {
  throw new Error(
    `сумма подобранных позиций ${fullyMatchedAmount} не сходится с totalKopecks ${SOURCE.totalKopecks}`,
  );
}

/**
 * Состав ответа зависит от этапа: подбор идёт по порядку, поэтому «подобрано N»
 * — это первые N позиций. Обратное (все позиции подобранны на «Заявка получена»)
 * выглядит как ошибка данных: артикул и цена появляются только после подбора.
 */
function itemsFor(state) {
  if (state.matched > SOURCE.processedCount) {
    throw new Error(
      `состояние ${state.key}: подобранных ${state.matched} больше, чем в данных задания (${SOURCE.processedCount})`,
    );
  }

  const matchedIds = new Set(
    allItems
      .filter((item) => item.state === 'matched')
      .slice(0, state.matched)
      .map((item) => item.id),
  );

  const excludedIds = new Set(state.excluded ?? []);

  return allItems.map((item) => {
    if (matchedIds.has(item.id)) {
      return item;
    }

    if (excludedIds.has(item.id)) {
      return {
        id: item.id,
        requested: item.requested,
        state: 'excluded',
        reason: { code: 'not_sourced' },
      };
    }

    return { id: item.id, requested: item.requested, state: 'sourcing' };
  });
}

function buildResponse(state) {
  const items = itemsFor(state);
  const matched = items.filter((item) => item.state === 'matched');
  const sourcing = items.filter((item) => item.state === 'sourcing');
  const excluded = items.filter((item) => item.state === 'excluded');
  const matchedAmount = matched.reduce((sum, item) => sum + item.offer.lineTotal.amount, 0);

  if (excluded.length > 0 && state.invoice !== true) {
    throw new Error(
      `состояние ${state.key}: исключённая позиция возможна только после предложения`,
    );
  }

  const reason = state.requiresAction
    ? {
        code: state.key === 'needs_clarification' ? 'item_clarification' : 'payment_required',
        itemIds: state.key === 'needs_clarification' ? sourcing.map((item) => item.id) : [],
      }
    : undefined;

  return {
    data: {
      id: `ord_${SOURCE.number}`,
      number: SOURCE.number,
      status: {
        key: state.key,
        requiresAction: state.requiresAction,
        ...(reason === undefined ? {} : { reason }),
      },
      payment: { status: state.payment },
      totals: {
        matchedCount: matched.length,
        totalCount: items.length,
        matchedAmount: money(matchedAmount),
      },
      items,
      invoice: state.invoice
        ? {
            number: SOURCE.invoice.number,
            downloadUrl: `/invoice/${SOURCE.invoice.filename}`,
            training: SOURCE.invoice.isTraining,
          }
        : null,
      customer: {
        name: SOURCE.payer.name,
        inn: SOURCE.payer.inn,
        kpp: SOURCE.payer.kpp,
        address: SOURCE.payer.address,
        email: SOURCE.payer.email,
      },
      links: { self: `/api/v1/orders/${SOURCE.number}` },
    },
    meta: {
      apiVersion: '1',
      demo: true,
      notice: SOURCE.payer.note,
    },
  };
}

rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });

const written = STATES.map((state) => {
  const suffix = state.key === DEFAULT_STATE ? '' : `.${state.key}`;
  const file = `${SOURCE.number}${suffix}.json`;

  writeFileSync(join(OUT_DIR, file), `${JSON.stringify(buildResponse(state), null, 2)}\n`);

  return file;
});

console.log(`моки API v1: ${written.length} файлов в public/api/v1/orders`);
for (const file of written) {
  console.log(`  ${file}`);
}
