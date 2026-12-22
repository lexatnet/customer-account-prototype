#!/usr/bin/env node
/**
 * Сверка цифр в README и runbook с артефактами репозитория.
 *
 * Правило: любая цифра-измерение (размер файла, сумма счёта, число состояний,
 * размер бандла) должна совпадать с тем, что лежит в репозитории сейчас. Скрипт
 * запускается в `pnpm check` и в CI, поэтому после изменения кода, моков, PDF
 * или зависимостей расхождение всплывает сразу, а не на ревью.
 *
 * Размер Docker-образа и сжатие nginx скрипт не проверяет: они требуют сборки
 * образа. Для них в README остаётся команда, которой цифра измерена.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const README = readFileSync(join(ROOT, 'README.md'), 'utf8');
const RUNBOOK = readFileSync(join(ROOT, 'docs/runbook.md'), 'utf8');
const DOCS = [
  ['README.md', README],
  ['docs/runbook.md', RUNBOOK],
];

const problems = [];
const ok = [];

function check(name, condition, detail) {
  if (condition) {
    ok.push(name);
  } else {
    problems.push(detail ?? name);
  }
}

/** 37977 → «37 977»: в документах тысячи разделены обычным пробелом. */
function spaced(value) {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

// 1. Размеры PDF: у любого упоминания файла счёта с «Б» на той же строке
//    размер должен совпадать с файлом в public/invoice.
const invoiceFiles = readdirSync(join(ROOT, 'public/invoice')).filter((name) =>
  name.endsWith('.pdf'),
);
const invoiceSizes = new Map(
  invoiceFiles.map((name) => [name, statSync(join(ROOT, 'public/invoice', name)).size]),
);

for (const [docName, text] of DOCS) {
  for (const line of text.split('\n')) {
    const file = /invoice-demo[a-z-]*\.pdf/.exec(line)?.[0];

    if (file === undefined || !file.includes('.pdf')) {
      continue;
    }

    const stated = /(\d{1,3}(?: \d{3})*) Б/.exec(line)?.[1];

    if (stated === undefined) {
      continue;
    }

    check(
      `${docName}: ${file} ${stated} Б`,
      stated === spaced(invoiceSizes.get(file)),
      `${docName}: ${file} указан как ${stated} Б, а файл весит ${spaced(invoiceSizes.get(file) ?? -1)} Б`,
    );
  }
}

check(
  'README: размер приложенного PDF не изменился',
  README.includes(`${spaced(79481)} Б`) &&
    statSync(join(ROOT, 'materials/invoice-demo.pdf')).size === 79481,
  `materials/invoice-demo.pdf весит ${statSync(join(ROOT, 'materials/invoice-demo.pdf')).size} Б, а в README ${spaced(79481)} Б`,
);

// 2. Суммы счетов: invoice.total и totals.matchedAmount в моках и цифры README.
const ordersDir = join(ROOT, 'public/api/v1/orders');
const orderFiles = readdirSync(ordersDir).filter((name) => name.endsWith('.json'));
const invoiceAmounts = new Map();

for (const file of orderFiles) {
  const { data } = JSON.parse(readFileSync(join(ordersDir, file), 'utf8'));

  if (data.invoice === null) {
    continue;
  }

  const total = data.invoice.total?.amount;

  check(
    `${file}: invoice.total = totals.matchedAmount`,
    total === data.totals.matchedAmount.amount,
    `${file}: сумма счёта ${total} не сходится с итогом ${data.totals.matchedAmount.amount}`,
  );
  invoiceAmounts.set(data.invoice.number, total);
}

for (const [number, amount] of invoiceAmounts) {
  const rubles = spaced(amount / 100);

  check(
    `README: ${number} — ${rubles} ₽`,
    README.includes(rubles) && README.includes(number),
    `README не называет сумму ${rubles} ₽ для счёта ${number}`,
  );
}

// 3. Число состояний демо.
check(
  'README: число состояний совпадает с моками',
  orderFiles.length === 12 && README.includes('двенадцать состояний'),
  `мок-состояний ${orderFiles.length}, а README говорит о двенадцати`,
);

// 4. Размер JS-бандла — сверяется только по свежей сборке: старый dist после
//    правок исходников показывал бы размер прошлой версии и краснел на пустом месте.
const distAsset = join(ROOT, 'dist/assets');
const newestSource = Math.max(
  // public/ сюда не входит: моки перезаписываются каждым prebuild и меняют
  // mtime, даже когда содержимое то же; их суммы сверяются выше.
  ...['src', 'package.json', 'vite.config.ts', 'index.html'].map((entry) => {
    const path = join(ROOT, entry);

    if (!existsSync(path)) {
      return 0;
    }

    const stats = statSync(path);

    if (!stats.isDirectory()) {
      return stats.mtimeMs;
    }

    const walk = (dir) =>
      Math.max(
        ...readdirSync(dir, { withFileTypes: true }).map((item) =>
          item.isDirectory() ? walk(join(dir, item.name)) : statSync(join(dir, item.name)).mtimeMs,
        ),
      );

    return walk(path);
  }),
);

const bundle = existsSync(distAsset)
  ? readdirSync(distAsset).find((name) => /^index-.*\.js$/.test(name))
  : undefined;

if (bundle !== undefined && statSync(join(distAsset, bundle)).mtimeMs >= newestSource) {
  const size = statSync(join(distAsset, bundle)).size;

  check(
    `README: JS-бандл ${spaced(size)} Б`,
    README.includes(spaced(size)),
    `JS-бандл ${bundle} весит ${spaced(size)} Б, а в README другое число (пересоберите pnpm build)`,
  );
} else {
  ok.push('свежей сборки нет — размер JS-бандла не проверялся (pnpm build + pnpm check:docs)');
}

for (const line of ok) {
  console.log(`  ok  ${line}`);
}

if (problems.length > 0) {
  console.error('\nЦифры в документации разошлись с артефактами:');
  for (const problem of problems) {
    console.error(`  - ${problem}`);
  }
  process.exit(1);
}

console.log(`\nцифры сверены: ${ok.length} проверок`);
