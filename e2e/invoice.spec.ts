import { execFileSync } from 'node:child_process';
import { readFileSync, statSync, writeFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

const PDF_BYTES = 37_977;
const APPROVED_PDF_BYTES = 38_159;
const MIXED_APPROVED_PDF_BYTES = 38_442;
const MIXED_DECLINED_PDF_BYTES = 38_008;

const SOURCE_ITEMS = (
  JSON.parse(readFileSync('materials/order.json', 'utf8')) as { items: Array<{ id: number }> }
).items;

const HAS_PDFTOTEXT = (() => {
  try {
    execFileSync('pdftotext', ['-v'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

test.describe('счёт', () => {
  test('файл отдаётся как PDF', async ({ request, baseURL }) => {
    const response = await request.get(new URL('invoice/invoice-demo.pdf', baseURL).href);
    const body = await response.body();

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/pdf');
    expect(body.length).toBe(PDF_BYTES);
    expect(body.subarray(0, 4).toString('latin1')).toBe('%PDF');
  });

  test('кнопка скачивания отдаёт учебный счёт', async ({ page }) => {
    await page.goto('./');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('invoice-download').click(),
    ]);

    expect(download.suggestedFilename()).toBe('invoice-demo.pdf');
    expect(await download.failure()).toBeNull();

    const filePath = await download.path();

    expect(filePath).toBeTruthy();
    expect(statSync(filePath as string).size).toBe(PDF_BYTES);
    expect(
      readFileSync(filePath as string)
        .subarray(0, 4)
        .toString('latin1'),
    ).toBe('%PDF');
  });

  test('второй счёт отдаётся как PDF', async ({ request, baseURL }) => {
    const response = await request.get(new URL('invoice/invoice-demo-approved.pdf', baseURL).href);
    const body = await response.body();

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/pdf');
    expect(body.length).toBe(APPROVED_PDF_BYTES);
    expect(body.subarray(0, 4).toString('latin1')).toBe('%PDF');
  });

  test('счета смешанных веток отдаются как PDF с точным размером', async ({ request, baseURL }) => {
    for (const { name, bytes } of [
      { name: 'invoice-demo-mixed-approved.pdf', bytes: MIXED_APPROVED_PDF_BYTES },
      { name: 'invoice-demo-mixed-declined.pdf', bytes: MIXED_DECLINED_PDF_BYTES },
    ]) {
      const response = await request.get(new URL(`invoice/${name}`, baseURL).href);
      const body = await response.body();

      expect(response.status()).toBe(200);
      expect(response.headers()['content-type']).toContain('application/pdf');
      expect(body.length).toBe(bytes);
      expect(body.subarray(0, 4).toString('latin1')).toBe('%PDF');
    }
  });

  test('согласованный вариант скачивает счёт с заменой', async ({ page }) => {
    await page.goto('./?state=proposal_ready_approved');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('invoice-download').click(),
    ]);

    expect(download.suggestedFilename()).toBe('invoice-demo-approved.pdf');
    expect(await download.failure()).toBeNull();
    expect(statSync((await download.path()) as string).size).toBe(APPROVED_PDF_BYTES);
  });

  test('смешанный вариант скачивает счёт на девять позиций', async ({ page }) => {
    await page.goto('./?state=proposal_ready_mixed_approved');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('invoice-download').click(),
    ]);

    expect(download.suggestedFilename()).toBe('invoice-demo-mixed-approved.pdf');
    expect(await download.failure()).toBeNull();
    expect(statSync((await download.path()) as string).size).toBe(MIXED_APPROVED_PDF_BYTES);
  });

  test('финальный счёт не обещает продолжающийся подбор', async ({ request, baseURL }) => {
    test.skip(!HAS_PDFTOTEXT, 'pdftotext не установлен');

    const response = await request.get(new URL('invoice/invoice-demo.pdf', baseURL).href);
    const file = test.info().outputPath('invoice-demo.pdf');

    writeFileSync(file, await response.body());

    const text = execFileSync('pdftotext', [file, '-'], { encoding: 'utf8' });

    expect(text).not.toContain('ожидает подбора');
    expect(text).toContain('не вошла в заказ');
  });

  test('число позиций в подзаголовке совпадает с числом строк счёта', async ({
    request,
    baseURL,
  }) => {
    test.skip(!HAS_PDFTOTEXT, 'pdftotext не установлен');

    const lastItem = SOURCE_ITEMS[SOURCE_ITEMS.length - 1];

    if (lastItem === undefined) {
      throw new Error('в materials/order.json нет позиций');
    }

    const excludedId = lastItem.id;

    for (const { name, subtitle, rows, clause } of [
      {
        name: 'invoice-demo.pdf',
        subtitle: /· (\d+) позиц/,
        rows: 9,
        clause: `позиция ${excludedId} не вошла в заказ`,
      },
      {
        name: 'invoice-demo-approved.pdf',
        subtitle: /в заказе (\d+) позиц/,
        rows: 10,
        clause: 'замена согласована',
      },
      {
        name: 'invoice-demo-mixed-approved.pdf',
        subtitle: /в заказе (\d+) позиц/,
        rows: 9,
        clause: `позиция ${excludedId - 1} не вошла в заказ`,
      },
      {
        name: 'invoice-demo-mixed-declined.pdf',
        subtitle: /· (\d+) позиц/,
        rows: 8,
        clause: 'покупатель отказался от замены',
      },
    ]) {
      const response = await request.get(new URL(`invoice/${name}`, baseURL).href);
      const file = test.info().outputPath(name);

      writeFileSync(file, await response.body());

      const text = execFileSync('pdftotext', [file, '-'], { encoding: 'utf8' });
      const stated = Number(subtitle.exec(text)?.[1]);
      const rowCount = (text.match(/арт\. /g) ?? []).length;

      expect(stated).toBe(rows);
      expect(rowCount).toBe(rows);
      expect(text).toContain(clause);
    }
  });

  test('до подбора позиций счёта нет, но объяснено почему', async ({ page }) => {
    await page.goto('./?state=sourcing');

    await expect(page.getByTestId('invoice-download')).toHaveCount(0);
    await expect(page.getByTestId('invoice-card')).toContainText('Счёт появится');
  });
});
