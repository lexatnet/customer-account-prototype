import { execFileSync } from 'node:child_process';
import { readFileSync, statSync, writeFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

const PDF_BYTES = 37_985;
const APPROVED_PDF_BYTES = 38_159;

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

  test('финальный счёт не обещает продолжающийся подбор', async ({ request, baseURL }) => {
    test.skip(!HAS_PDFTOTEXT, 'pdftotext не установлен');

    const response = await request.get(new URL('invoice/invoice-demo.pdf', baseURL).href);
    const file = test.info().outputPath('invoice-demo.pdf');

    writeFileSync(file, await response.body());

    const text = execFileSync('pdftotext', [file, '-'], { encoding: 'utf8' });

    expect(text).not.toContain('ожидает подбора');
    expect(text).toContain('не вошла в заказ');
  });

  test('до подбора позиций счёта нет, но объяснено почему', async ({ page }) => {
    await page.goto('./?state=sourcing');

    await expect(page.getByTestId('invoice-download')).toHaveCount(0);
    await expect(page.getByTestId('invoice-card')).toContainText('Счёт появится');
  });
});
