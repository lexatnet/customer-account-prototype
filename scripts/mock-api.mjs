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
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  APPROVED_AMOUNT,
  BASE_AMOUNT,
  EXCLUDED_BEFORE_APPROVAL_ITEM_ID,
  INVOICE_AMOUNTS,
  INVOICES,
  MIXED_APPROVED_AMOUNT,
  MIXED_DECLINED_AMOUNT,
  ROOT,
  SOURCE,
  SUBSTITUTION_ITEM_ID,
  buildItems,
  money,
  sumLines,
} from './lib/order-data.mjs';

const OUT_DIR = join(ROOT, 'public/api/v1/orders');

/**
 * Состояния демо. `matched` — сколько первых позиций задания подобрано,
 * `tenth` — что происходит с десятой позицией (её не удалось подобрать точно),
 * `invoice` — какой счёт выставлен.
 */
const STATES = [
  {
    key: 'received',
    matched: 0,
    tenth: 'sourcing',
    invoice: null,
    payment: 'unpaid',
    action: null,
  },
  // Снимок из брифа: девять позиций подобраны, одна ещё в подборе, итог по
  // оценённым 131 786 ₽. Счёта нет — выставлять его пока не по чему.
  {
    key: 'sourcing',
    matched: 9,
    tenth: 'sourcing',
    invoice: null,
    payment: 'unpaid',
    action: null,
  },
  // Точного совпадения по десятой позиции нет — предлагаем аналог и ждём решения.
  {
    key: 'awaiting_approval',
    matched: 9,
    tenth: 'substitution',
    invoice: null,
    payment: 'unpaid',
    action: 'approve',
  },
  // До согласования уже видно, что девятую позицию подобрать не удалось:
  // она исключена, а по десятой всё ещё ждём решения по замене.
  {
    key: 'awaiting_approval_mixed',
    statusKey: 'awaiting_approval',
    matched: 8,
    tenth: 'substitution',
    excludedBeforeApproval: EXCLUDED_BEFORE_APPROVAL_ITEM_ID,
    invoice: null,
    payment: 'unpaid',
    action: 'approve',
  },
  // Товар и замену по десятой позиции подобрать не удалось: она не вошла в
  // заказ, счёт на девять позиций.
  {
    key: 'proposal_ready',
    matched: 9,
    tenth: 'excluded',
    invoice: 'main',
    payment: 'unpaid',
    action: 'pay',
  },
  // Замена согласована: десять позиций, счёт перевыставлен на 148 986 ₽.
  {
    key: 'proposal_ready_approved',
    matched: 9,
    tenth: 'matched',
    invoice: 'approved',
    payment: 'unpaid',
    action: 'pay',
  },
  // Смешанный случай, замена согласована: девять позиций в заказе, девятой нет,
  // счёт на 131 744 ₽.
  {
    key: 'proposal_ready_mixed_approved',
    statusKey: 'proposal_ready',
    matched: 8,
    tenth: 'matched',
    excludedBeforeApproval: EXCLUDED_BEFORE_APPROVAL_ITEM_ID,
    invoice: 'mixedApproved',
    payment: 'unpaid',
    action: 'pay',
  },
  // Смешанный случай, от замены отказались: восемь позиций, счёт на 114 544 ₽.
  {
    key: 'proposal_ready_mixed_declined',
    statusKey: 'proposal_ready',
    matched: 8,
    tenth: 'declined',
    excludedBeforeApproval: EXCLUDED_BEFORE_APPROVAL_ITEM_ID,
    invoice: 'mixedDeclined',
    payment: 'unpaid',
    action: 'pay',
  },
  // Замену отклонили: позиция не вошла в заказ по решению покупателя.
  // Демо-ключ при этом ведёт на тот же этап proposal_ready.
  {
    key: 'proposal_ready_declined',
    statusKey: 'proposal_ready',
    matched: 9,
    tenth: 'declined',
    invoice: 'main',
    payment: 'unpaid',
    action: 'pay',
  },
  {
    key: 'paid_preparing',
    matched: 9,
    tenth: 'excluded',
    invoice: 'main',
    payment: 'paid',
    action: null,
  },
  {
    key: 'shipped',
    matched: 9,
    tenth: 'excluded',
    invoice: 'main',
    payment: 'paid',
    action: null,
  },
  {
    key: 'cancelled',
    matched: 3,
    tenth: 'sourcing',
    invoice: null,
    payment: 'unpaid',
    action: null,
  },
];

/** Состояние по умолчанию отдаётся по «настоящему» адресу без суффикса. */
const DEFAULT_STATE = 'proposal_ready';

function statusReason(state, items) {
  if (state.action === 'approve') {
    const waiting = items.filter((item) => item.state === 'substitution').map((item) => item.id);

    return { code: 'substitution_approval', itemIds: waiting };
  }

  if (state.action === 'pay') {
    return { code: 'payment_required', itemIds: [] };
  }

  return undefined;
}

function buildResponse(state) {
  const items = buildItems(state);
  const matched = items.filter((item) => item.state === 'matched');
  const matchedAmount = sumLines(matched);
  const invoice = state.invoice === null ? null : INVOICES[state.invoice];

  // Счёт обязан сходиться со строками: это единственная проверка, которая
  // ловит ошибку в генераторе раньше, чем её увидит покупатель.
  if (invoice !== null) {
    const expected = INVOICE_AMOUNTS[state.invoice];

    if (matchedAmount !== expected) {
      throw new Error(
        `состояние ${state.key}: сумма строк ${matchedAmount} не сходится со счётом ${invoice.number} (${expected})`,
      );
    }
  }

  if (state.action === 'approve' && !items.some((item) => item.state === 'substitution')) {
    throw new Error(`состояние ${state.key}: согласование без предложенной замены`);
  }

  if (items.some((item) => item.state === 'substitution') && state.invoice !== null) {
    throw new Error(`состояние ${state.key}: счёт не выставляется, пока замена не согласована`);
  }

  // Счёт — документ с финальным составом: «ещё подбираем» и «выставлен счёт»
  // одновременно означают, что покупатель заплатит за заказ, который ещё меняется.
  if (state.invoice !== null && items.some((item) => item.state === 'sourcing')) {
    throw new Error(`состояние ${state.key}: счёт выставлен, а часть позиций ещё в подборе`);
  }

  const reason = statusReason(state, items);

  return {
    data: {
      id: `ord_${SOURCE.number}`,
      number: SOURCE.number,
      status: {
        key: state.statusKey ?? state.key,
        requiresAction: state.action !== null,
        ...(reason === undefined ? {} : { reason }),
      },
      payment: { status: state.payment },
      totals: {
        matchedCount: matched.length,
        totalCount: items.length,
        matchedAmount: money(matchedAmount),
      },
      items,
      invoice,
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

if (!STATES.some((state) => state.key === 'awaiting_approval')) {
  throw new Error('потерялось состояние согласования');
}

if (SUBSTITUTION_ITEM_ID !== 10) {
  throw new Error('аналог предлагается только по десятой позиции');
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
console.log(`суммы: базовый счёт ${BASE_AMOUNT} коп., со заменой ${APPROVED_AMOUNT} коп.`);
console.log(
  `смешанные счета: с заменой ${MIXED_APPROVED_AMOUNT} коп., после отказа ${MIXED_DECLINED_AMOUNT} коп.`,
);
