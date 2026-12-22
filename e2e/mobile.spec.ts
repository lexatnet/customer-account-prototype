import { expect, test } from '@playwright/test';

test.describe('телефон', () => {
  test.skip(({ isMobile }) => !isMobile, 'проверки только для мобильного проекта');

  test('нет горизонтальной прокрутки и мелкого текста', async ({ page }) => {
    await page.goto('./');

    const metrics = await page.evaluate(() => {
      const visible = (element: Element) => element.getClientRects().length > 0;
      const textNodes = [
        ...document.querySelectorAll<HTMLElement>('p, span, td, th, dt, dd, a, li, h1, h2, h3'),
      ]
        .filter(
          (element) =>
            visible(element) &&
            element.innerText.trim().length > 0 &&
            !element.querySelector('p, span, td, th, dt, dd, a, li, h1, h2, h3'),
        )
        .map((element) => Number.parseFloat(getComputedStyle(element).fontSize));

      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        minFontSize: Math.min(...textNodes),
      };
    });

    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
    expect(metrics.minFontSize).toBeGreaterThanOrEqual(14);
  });

  test('на 360 px нет горизонтальной прокрутки', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('./');

    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));

    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
  });

  test('итог и счёт доступны без прокрутки до конца', async ({ page }) => {
    await page.goto('./');

    const stickyTotal = page.getByTestId('sticky-total');

    await expect(stickyTotal).toBeVisible();
    await expect(stickyTotal).toHaveText(/131\s786\s₽/);

    const bar = page.locator('a[download]:has-text("Скачать счёт")');

    await expect(bar).toBeVisible();

    const box = await bar.boundingBox();

    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  });

  test('на экране ошибки тоже нет мелкого текста', async ({ page }) => {
    await page.goto('./?api=fail');

    const error = page.getByTestId('order-error');

    await expect(error).toBeVisible();

    const minFontSize = await error.evaluate((root) =>
      Math.min(
        ...[...root.querySelectorAll<HTMLElement>('*')]
          .filter((element) => element.innerText.trim().length > 0)
          .map((element) => Number.parseFloat(getComputedStyle(element).fontSize)),
      ),
    );

    expect(minFontSize).toBeGreaterThanOrEqual(14);
  });

  test('таблицы на телефоне нет, позиции — карточками', async ({ page }) => {
    await page.goto('./');

    await expect(page.getByTestId('items-table')).toBeHidden();
    await expect(page.locator('ul.divide-y > li')).toHaveCount(9);
  });
});
