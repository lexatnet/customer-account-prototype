import { expect, test } from '@playwright/test';

test.describe('страница заявки', () => {
  test('показывает номер, статус, позиции, итог и реквизиты', async ({ page, isMobile }) => {
    await page.goto('./');

    await expect(page).toHaveTitle(/Заявка №853933/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Заявка №853933');
    await expect(page.getByText('Счёт готов, ждём оплату').first()).toBeVisible();

    const itemRows = isMobile
      ? page.locator('ul.divide-y > li')
      : page.locator('[data-testid="items-table"] tbody tr');

    await expect(itemRows).toHaveCount(9);

    await expect(page.getByTestId('order-total')).toHaveText(/131\s786\s₽/);
    await expect(page.getByText('Итого по 9 из 10 позиций').first()).toBeVisible();

    // Счёт выставлен только по финальному составу: десятая позиция не вошла в заказ.
    const excluded = page.getByTestId('excluded-items');

    await expect(excluded).toContainText('Тройник DN160/110 45°');
    await expect(excluded).toContainText('не удалось подобрать товар и замену');
    await expect(page.getByTestId('pending-items')).toHaveCount(0);

    await expect(page.getByText('ООО Учебный покупатель')).toBeVisible();
    await expect(page.getByText('0000000000')).toBeVisible();

    await expect(page.getByRole('status')).toContainText('Нужно ваше действие');
  });

  test('на каждом этапе показывает, что происходит и что дальше', async ({ page }) => {
    await page.goto('./?state=sourcing');

    const current = page.locator('li[aria-current="step"]');

    await expect(current).toHaveCount(1);
    await expect(current).toContainText('Подбор');
    await expect(page.getByTestId('state-description')).toContainText('Подобрано 9 из 10 позиций');
    await expect(page.getByTestId('invoice-download')).toHaveCount(0);
  });

  test('неподобранная позиция не выглядит бесплатной', async ({ page }) => {
    await page.goto('./?state=sourcing');

    const pending = page.getByTestId('pending-items');

    await expect(pending).toContainText('Тройник DN160/110 45°');
    await expect(pending).toContainText('Цена: —');
    await expect(pending).toContainText('Срок: уточняется');
    await expect(pending).toContainText('не входит в счёт и в итог');
    await expect(pending).not.toContainText('0,00');
  });

  test('на согласовании позиция из itemIds помечена «Ждёт вашего решения»', async ({ page }) => {
    await page.goto('./?state=awaiting_approval');

    const badge = page.getByTestId('waiting-badge');

    await expect(badge).toHaveCount(1);
    await expect(page.getByTestId('substitution-item')).toContainText('Ждёт вашего решения');
  });

  test('?api=slow показывает скелет, потом данные', async ({ page }) => {
    await page.goto('./?api=slow');

    await expect(page.getByTestId('order-skeleton')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Заявка №853933');
  });

  test('?api=fail показывает экран ошибки с повтором', async ({ page }) => {
    await page.goto('./?api=fail');

    const error = page.getByTestId('order-error');

    await expect(error).toBeVisible();
    await expect(error).toContainText('Нет связи с сервером');
    await expect(page.getByTestId('order-retry')).toBeVisible();
  });

  test('«Повторить» после обрыва связи загружает заявку', async ({ page }) => {
    await page.goto('./?api=flaky');

    await expect(page.getByTestId('order-error')).toBeVisible();
    await page.getByTestId('order-retry').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Заявка №853933');
    await expect(page.getByTestId('order-error')).toHaveCount(0);
  });
});
