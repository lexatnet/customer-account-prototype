#!/usr/bin/env node
/**
 * Генератор двух учебных счетов из той же модели, что и моки API.
 *
 * `public/invoice/invoice-demo.pdf` — финальный счёт на 9 позиций: десятая
 * позиция не вошла в заказ, подбор закрыт. Приложенный к заданию PDF лежит
 * в `materials/invoice-demo.pdf` и не отдаётся демо: его сноска обещает
 * продолжающийся подбор, а на шаге «Счёт готов» это уже неправда.
 *
 * `public/invoice/invoice-demo-approved.pdf` — второй счёт на 10 позиций:
 * замена согласована, сумма 148 986 ₽.
 *
 * Рендерим HTML в PDF через chromium из Playwright. В CI этот скрипт не
 * запускается: готовые файлы лежат в репозитории, пересобрать — `pnpm invoice:pdf`.
 */
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import {
  APPROVED_AMOUNT,
  BASE_AMOUNT,
  INVOICES,
  ROOT,
  SOURCE,
  SUBSTITUTION_ITEM_ID,
  buildItems,
  formatRub,
  sumLines,
} from './lib/order-data.mjs';

const require = createRequire(import.meta.url);

function loadChromium() {
  const store = join(ROOT, 'node_modules/.pnpm');
  const dir = readdirSync(store).find((name) => name.startsWith('playwright-core@'));

  if (!dir) {
    throw new Error('playwright-core не найден: pnpm add -D @playwright/test');
  }

  return require(join(store, dir, 'node_modules/playwright-core')).chromium;
}

function buildRows(items, { markSubstitution }) {
  return items
    .map((item, index) => {
      if (item.state !== 'matched') {
        throw new Error(`позиция ${item.id}: в счёте не может быть неподобранной позиции`);
      }

      const note =
        markSubstitution && item.id === SUBSTITUTION_ITEM_ID ? ' (замена, согласована)' : '';

      return `
      <tr>
        <td class="num">${index + 1}</td>
        <td>
          <div class="name">${item.offer.supplier.name}${note}</div>
          <div class="sku">арт. ${item.offer.supplier.sku}</div>
        </td>
        <td class="num">${item.requested.quantity} ${item.requested.unit}</td>
        <td class="num">${formatRub(item.offer.unitPrice.amount)}</td>
        <td class="num strong">${formatRub(item.offer.lineTotal.amount)}</td>
      </tr>`;
    })
    .join('');
}

function renderHtml({ number, subtitle, items, total, footer, markSubstitution }) {
  return `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="utf-8" />
    <style>
      * { box-sizing: border-box; }
      body {
        margin: 0;
        padding: 32px 36px;
        font: 12px/1.45 -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;
        color: #1b2430;
      }
      .demo {
        border: 1px dashed #9aa4b2;
        border-radius: 6px;
        padding: 8px 10px;
        margin-bottom: 18px;
        font-size: 11px;
        color: #4b5563;
        background: #f6f8fa;
      }
      h1 { margin: 0 0 4px; font-size: 20px; letter-spacing: -0.01em; }
      .sub { color: #5f6977; margin: 0 0 16px; }
      .parties { display: flex; gap: 32px; margin-bottom: 18px; }
      .parties div { flex: 1; }
      .label { color: #5f6977; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; }
      table { width: 100%; border-collapse: collapse; margin-top: 6px; }
      th {
        text-align: left;
        font-size: 10px;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: #5f6977;
        border-bottom: 1px solid #d5dbe3;
        padding: 6px 8px;
      }
      td { padding: 7px 8px; border-bottom: 1px solid #e7ebf0; vertical-align: top; }
      .num { text-align: right; white-space: nowrap; }
      .strong { font-weight: 600; }
      .name { font-weight: 500; }
      .sku { color: #5f6977; font-size: 10px; }
      .total {
        margin-top: 14px;
        display: flex;
        justify-content: flex-end;
        gap: 18px;
        align-items: baseline;
      }
      .total .label { font-size: 11px; }
      .total .sum { font-size: 18px; font-weight: 700; }
      .foot { margin-top: 22px; font-size: 10px; color: #5f6977; border-top: 1px solid #e7ebf0; padding-top: 8px; }
    </style>
  </head>
  <body>
    <div class="demo">
      УЧЕБНЫЙ СЧЁТ. Вымышленные реквизиты и суммы. Не для реальных платежей.
    </div>

    <h1>Счёт на оплату ${number}</h1>
    <p class="sub">${subtitle}</p>

    <div class="parties">
      <div>
        <div class="label">Поставщик</div>
        <div>ООО «Учебная торговая компания»</div>
        <div class="sku">ИНН 0000000000 · КПП 000000000</div>
      </div>
      <div>
        <div class="label">Покупатель</div>
        <div>${SOURCE.payer.name}</div>
        <div class="sku">ИНН ${SOURCE.payer.inn} · КПП ${SOURCE.payer.kpp}</div>
        <div class="sku">${SOURCE.payer.address}</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>№</th>
          <th>Товар</th>
          <th class="num">Кол-во</th>
          <th class="num">Цена</th>
          <th class="num">Сумма</th>
        </tr>
      </thead>
      <tbody>${buildRows(items, { markSubstitution })}</tbody>
    </table>

    <div class="total">
      <span class="label">Итого к оплате</span>
      <span class="sum">${formatRub(total)} руб.</span>
    </div>

    <div class="foot">
      ${footer}
    </div>
  </body>
</html>`;
}

const mainItems = buildItems({ matched: 9, tenth: 'excluded' }).filter(
  (item) => item.state === 'matched',
);
const mainTotal = sumLines(mainItems);

if (mainTotal !== BASE_AMOUNT) {
  throw new Error(`итог ${mainTotal} не сходится с ожидаемым ${BASE_AMOUNT}`);
}

const approvedItems = buildItems({ matched: 9, tenth: 'matched' });
const approvedTotal = sumLines(approvedItems);

if (approvedTotal !== APPROVED_AMOUNT) {
  throw new Error(`итог ${approvedTotal} не сходится с ожидаемым ${APPROVED_AMOUNT}`);
}

const invoices = [
  {
    file: join(ROOT, 'public/invoice/invoice-demo.pdf'),
    html: renderHtml({
      number: INVOICES.main.number,
      subtitle: `Заявка №${SOURCE.number} · девять позиций, позиция 10 не вошла в заказ`,
      items: mainItems,
      total: mainTotal,
      markSubstitution: false,
      footer:
        'Позиция 10 не вошла в заказ: подбор закрыт, в счёт и итог не включена. ' +
        'НДС отдельной строкой не выделяется. Учебный документ.',
    }),
    label: 'финальный счёт на 9 позиций',
  },
  {
    file: join(ROOT, 'public/invoice/invoice-demo-approved.pdf'),
    html: renderHtml({
      number: INVOICES.approved.number,
      subtitle: `Заявка №${SOURCE.number} · замена согласована, в заказе 10 позиций`,
      items: approvedItems,
      total: approvedTotal,
      markSubstitution: true,
      footer:
        'Позиция 10 подобрана заменой: точного совпадения не было, замена согласована ' +
        'покупателем. НДС отдельной строкой не выделяется. Учебный документ.',
    }),
    label: 'счёт с заменой на 10 позиций',
  },
];

const chromium = loadChromium();
const browser = await chromium.launch();

for (const invoice of invoices) {
  const page = await browser.newPage();

  await page.setContent(invoice.html, { waitUntil: 'load' });

  const pdf = await page.pdf({
    format: 'A4',
    printBackground: true,
    margin: { top: '12mm', bottom: '12mm', left: '10mm', right: '10mm' },
  });

  await page.close();
  mkdirSync(dirname(invoice.file), { recursive: true });
  writeFileSync(invoice.file, pdf);

  console.log(`${invoice.label}: ${invoice.file} (${pdf.length} Б)`);
}

await browser.close();
