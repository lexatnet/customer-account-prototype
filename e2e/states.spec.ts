import { expect, test } from '@playwright/test';

interface ExpectedState {
  key: string;
  title: string;
  /** Текущий шаг цепочки; null — цепочки нет (отмена). */
  step: string | null;
  /** Показывается ли цепочка этапов вообще. */
  chain: boolean;
  banner: string | null;
  invoice: boolean;
  payment: string;
}

const STATES: ExpectedState[] = [
  {
    key: 'received',
    title: 'Заявка получена',
    step: 'Получена',
    chain: true,
    banner: null,
    invoice: false,
    payment: 'Не оплачен',
  },
  {
    key: 'sourcing',
    title: 'Подбираем товары',
    step: 'Подбор',
    chain: true,
    banner: null,
    invoice: false,
    payment: 'Не оплачен',
  },
  {
    key: 'proposal_ready',
    title: 'Счёт готов, ждём оплату',
    step: 'Оплата',
    chain: true,
    banner: 'Нужно ваше действие',
    invoice: true,
    payment: 'Не оплачен',
  },
  {
    key: 'awaiting_approval',
    title: 'Согласование замены',
    step: 'Подбор',
    chain: true,
    banner: 'Нужно согласовать замену',
    invoice: false,
    payment: 'Не оплачен',
  },
  {
    key: 'awaiting_approval_mixed',
    title: 'Согласование замены',
    step: 'Подбор',
    chain: true,
    banner: 'Нужно согласовать замену',
    invoice: false,
    payment: 'Не оплачен',
  },
  {
    key: 'proposal_ready_approved',
    title: 'Счёт готов, ждём оплату',
    step: 'Оплата',
    chain: true,
    banner: 'Нужно ваше действие',
    invoice: true,
    payment: 'Не оплачен',
  },
  {
    key: 'proposal_ready_mixed_approved',
    title: 'Счёт готов, ждём оплату',
    step: 'Оплата',
    chain: true,
    banner: 'Нужно ваше действие',
    invoice: true,
    payment: 'Не оплачен',
  },
  {
    key: 'proposal_ready_mixed_declined',
    title: 'Счёт готов, ждём оплату',
    step: 'Оплата',
    chain: true,
    banner: 'Нужно ваше действие',
    invoice: true,
    payment: 'Не оплачен',
  },
  {
    key: 'proposal_ready_declined',
    title: 'Счёт готов, ждём оплату',
    step: 'Оплата',
    chain: true,
    banner: 'Нужно ваше действие',
    invoice: true,
    payment: 'Не оплачен',
  },
  {
    key: 'paid_preparing',
    title: 'Готовим отгрузку',
    step: 'Сборка',
    chain: true,
    banner: null,
    invoice: true,
    payment: 'Оплачен',
  },
  {
    key: 'shipped',
    title: 'Заказ отгружен',
    step: 'Отгружено',
    chain: true,
    banner: null,
    invoice: true,
    payment: 'Оплачен',
  },
  {
    key: 'cancelled',
    title: 'Заявка отменена',
    step: null,
    chain: false,
    banner: null,
    invoice: false,
    payment: 'Не оплачен',
  },
];

for (const state of STATES) {
  test(`состояние ${state.key}: ${state.title}`, async ({ page }) => {
    await page.goto(`./?state=${state.key}`);

    const view = page.getByTestId('order-view');

    await expect(view.getByText(state.title).first()).toBeVisible();

    const current = page.locator('li[aria-current="step"]');

    if (!state.chain) {
      await expect(page.locator('ol[aria-label="Этапы обработки заявки"]')).toHaveCount(0);
      await expect(page.getByTestId('cancelled-notice')).toBeVisible();
    } else {
      await expect(current).toHaveCount(1);
      await expect(current).toContainText(state.step ?? '');
    }

    if (state.banner === null) {
      await expect(page.getByRole('status')).toHaveCount(0);
    } else {
      await expect(page.getByRole('status')).toContainText(state.banner);
    }

    await expect(page.getByTestId('invoice-download')).toHaveCount(state.invoice ? 1 : 0);
    await expect(view.getByText(state.payment).first()).toBeVisible();
  });
}

test.describe('переключение состояний', () => {
  test('селект в шапке меняет состояние и адрес', async ({ page, isMobile }) => {
    test.skip(
      isMobile,
      'на телефоне переключатель — блок в начале страницы, он проверяется отдельно',
    );

    await page.goto('./?state=received');
    await page.getByTestId('demo-switcher').selectOption('paid_preparing');

    await expect(page).toHaveURL(/\?state=paid_preparing$/);
    await expect(page.locator('li[aria-current="step"]')).toContainText('Сборка');
    await expect(page.getByText('Оплачен').first()).toBeVisible();
  });

  test('селект на телефоне меняет состояние и адрес', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'селект показывается только на телефоне');

    await page.goto('./?state=received');
    await page.locator('#demo-state').selectOption('shipped');

    await expect(page).toHaveURL(/\?state=shipped$/);
    await expect(page.locator('li[aria-current="step"]')).toContainText('Отгружено');
  });

  test('назад и вперёд возвращают состояние', async ({ page, isMobile }) => {
    await page.goto('./?state=received');

    if (isMobile) {
      await page.locator('#demo-state').selectOption('sourcing');
    } else {
      await page.getByTestId('demo-switcher').selectOption('sourcing');
    }

    await expect(page).toHaveURL(/\?state=sourcing$/);
    await expect(page.locator('li[aria-current="step"]')).toContainText('Подбор');

    await page.goBack();

    await expect(page).toHaveURL(/\?state=received$/);
    await expect(page.locator('li[aria-current="step"]')).toContainText('Получена');

    await page.goForward();

    await expect(page).toHaveURL(/\?state=sourcing$/);
    await expect(page.locator('li[aria-current="step"]')).toContainText('Подбор');
  });

  test('смена состояния поднимает страницу наверх', async ({ page, isMobile }) => {
    await page.goto('./?state=received');
    await page.locator('h1').waitFor();

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));

    const selector = isMobile ? '#demo-state' : '[data-testid="demo-switcher"]';
    const next = isMobile ? 'shipped' : 'paid_preparing';

    await page.evaluate(
      ({ selector: selectSelector, value }) => {
        const select = document.querySelector(selectSelector);

        if (select instanceof HTMLSelectElement) {
          select.value = value;
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }
      },
      { selector, value: next },
    );

    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('все двенадцать состояний и четыре группы сохранены', async ({ page, isMobile }) => {
    await page.goto('./?state=received');

    const select = isMobile ? page.locator('#demo-state') : page.getByTestId('demo-switcher');

    await expect(select.locator('option')).toHaveCount(12);
    await expect(select.locator('optgroup')).toHaveCount(4);
    await expect(select.locator('optgroup').first()).toHaveAttribute('label', 'В работе');
    await expect(select.locator('option[value="proposal_ready_approved"]')).toHaveCount(1);
    await expect(select.locator('option[value="proposal_ready_declined"]')).toHaveCount(1);
    await expect(select.locator('option[value="awaiting_approval_mixed"]')).toHaveCount(1);
    await expect(select.locator('option[value="proposal_ready_mixed_approved"]')).toHaveCount(1);
    await expect(select.locator('option[value="proposal_ready_mixed_declined"]')).toHaveCount(1);
  });

  test('ссылка «Снимок из задания» ведёт в sourcing', async ({ page, isMobile }) => {
    await page.goto('./?state=proposal_ready');

    const link = isMobile
      ? page.getByTestId('demo-snapshot-link-inline')
      : page.getByTestId('demo-snapshot-link');

    await link.click();

    await expect(page).toHaveURL(/\?state=sourcing$/);
    await expect(page.locator('li[aria-current="step"]')).toContainText('Подбор');
  });

  test('неизвестное состояние падает на готовое предложение', async ({ page }) => {
    await page.goto('./?state=nonsense');

    await expect(page.locator('li[aria-current="step"]')).toContainText('Оплата');
    await expect(page.getByText('Счёт готов, ждём оплату').first()).toBeVisible();
  });
});

test.describe('семантика подбора, суммы и следующего шага', () => {
  test('отменённая заявка не обещает продолжения', async ({ page }) => {
    await page.goto('./?state=cancelled');

    const pending = page.getByTestId('pending-items');

    await expect(pending).toContainText('Подбор остановлен — 7');
    await expect(pending).toContainText('Заявка отменена');
    await expect(pending).not.toContainText('Подбираем товар');
    await expect(pending).not.toContainText('сообщим, когда подберём');
    await expect(page.getByTestId('totals-note')).toContainText('Счёт не выставлялся');
    await expect(page.getByTestId('total-caption')).toContainText('справочно');
    await expect(page.getByTestId('next-step')).toHaveCount(0);
  });

  test('полученная заявка: подбор ещё не начался, суммы нет', async ({ page }) => {
    await page.goto('./?state=received');

    const pending = page.getByTestId('pending-items');

    await expect(pending).toContainText('Ожидают подбора — 10');
    await expect(pending).toContainText('Подбор ещё не начался');
    await expect(pending).not.toContainText('Подбираем товар');
    await expect(page.getByTestId('totals-note')).toContainText('Подбор ещё не начался');
    await expect(page.getByTestId('total-caption')).toContainText('Сумма пока не сформирована');
    await expect(page.getByTestId('order-total')).toContainText('—');
    await expect(page.getByTestId('order-total')).not.toContainText('0 ₽');
    await expect(page.getByTestId('next-step')).toContainText('подберём товары');
    await expect(page.getByTestId('invoice-download')).toHaveCount(0);
  });

  test('в подборе: одна позиция и честная следующая', async ({ page }) => {
    await page.goto('./?state=sourcing');

    await expect(page.getByTestId('pending-items')).toContainText('В подборе — 1');
    await expect(page.getByTestId('totals-note')).toContainText('1 позиция из 10 ещё без цены');
    await expect(page.getByTestId('next-step')).toContainText('пришлём предложение и счёт');
  });

  test('сборка и отгрузка показывают следующий шаг без баннера', async ({ page }) => {
    await page.goto('./?state=paid_preparing');

    await expect(page.getByTestId('next-step')).toContainText('передадим заказ в доставку');
    await expect(page.getByRole('status')).toHaveCount(0);

    await page.goto('./?state=shipped');

    await expect(page.getByTestId('next-step')).toContainText('доставка по адресу');
    await expect(page.getByRole('status')).toHaveCount(0);
  });

  test('оплата: баннер есть, отдельной строки «Дальше» нет', async ({ page }) => {
    await page.goto('./?state=proposal_ready');

    await expect(page.getByRole('status')).toHaveCount(1);
    await expect(page.getByTestId('next-step')).toHaveCount(0);
  });

  test('описание состояния считает по данным заказа', async ({ page }) => {
    const description = page.getByTestId('state-description');

    await page.goto('./?state=sourcing');
    await expect(description).toHaveText(
      'Подобрано 9 из 10 позиций, по остальным ищем поставщика.',
    );

    await page.goto('./?state=proposal_ready');
    await expect(description).toHaveText(
      'Счёт выставлен на 9 из 10 позиций, 1 позиция не вошла в заказ.',
    );

    await page.goto('./?state=awaiting_approval');
    await expect(description).toHaveText(
      'По 1 позиции точного совпадения нет — предлагаем аналог.',
    );

    await page.goto('./?state=awaiting_approval_mixed');
    await expect(description).toHaveText(
      'По 1 позиции точного совпадения нет — предлагаем аналог. По 1 позиции товар и замену подобрать не удалось — она не войдёт в заказ.',
    );

    await page.goto('./?state=proposal_ready_approved');
    await expect(description).toHaveText(
      'Замена согласована: в заказе 10 позиций, счёт перевыставлен.',
    );
  });

  test('описание не содержит словесных числительных', async ({ page }) => {
    for (const state of [
      'sourcing',
      'proposal_ready',
      'awaiting_approval',
      'awaiting_approval_mixed',
      'proposal_ready_approved',
    ]) {
      await page.goto(`./?state=${state}`);
      await expect(page.getByTestId('state-description')).not.toHaveText(
        /девят|десят|последн|предпоследн/i,
      );
    }
  });

  test('шапка, счёт и итог используют одну формулировку состава', async ({ page }) => {
    await page.goto('./?state=proposal_ready');

    await expect(
      page.getByTestId('order-view').getByText('Подобрано 9 из 10 позиций').first(),
    ).toBeVisible();
    await expect(page.getByTestId('invoice-card')).toContainText('9 из 10 позиций');
    await expect(page.getByTestId('total-caption')).toHaveText('Итого по 9 из 10 позиций');

    await page.goto('./?state=proposal_ready_approved');

    await expect(
      page.getByTestId('order-view').getByText('Подобрано 10 из 10 позиций').first(),
    ).toBeVisible();
    await expect(page.getByTestId('invoice-card')).toContainText('10 из 10 позиций');
    await expect(page.getByTestId('total-caption')).toHaveText('Итого по 10 из 10 позиций');
  });
});

test.describe('вне цепочки', () => {
  test('согласование показывает паузу на подборе, а не пустую цепочку', async ({ page }) => {
    await page.goto('./?state=awaiting_approval');

    const current = page.locator('li[aria-current="step"]');

    await expect(current).toContainText('Подбор');
    await expect(current).toContainText('на паузе');
    await expect(page.getByTestId('order-view').getByText('Получена').first()).toBeVisible();
    await expect(page.getByRole('status')).toContainText('Нужно согласовать замену');
    await expect(page.getByTestId('substitution-item')).toContainText('DEMO-010');
    await expect(page.getByTestId('approve-substitution')).toBeVisible();
    await expect(page.getByTestId('exclude-substitution')).toBeVisible();
  });

  test('согласование замены переводит заказ на десять позиций и второй счёт', async ({ page }) => {
    await page.goto('./?state=awaiting_approval');

    await page.getByTestId('approve-substitution').click();

    await expect(page).toHaveURL(/state=proposal_ready_approved/);
    await expect(page.getByTestId('order-total')).toContainText('148 986');
    await expect(page.getByTestId('items-table').locator('tbody tr')).toHaveCount(10);
    await expect(page.getByTestId('invoice-card')).toContainText('DEMO-853933-2');
    await expect(page.getByTestId('approval-panel')).toHaveCount(0);
  });

  test('исключение позиции оставляет девять позиций и прежний счёт', async ({ page }) => {
    await page.goto('./?state=awaiting_approval');

    await page.getByTestId('exclude-substitution').click();

    await expect(page).toHaveURL(/state=proposal_ready_declined/);
    await expect(page.getByTestId('order-total')).toContainText('131 786');
    await expect(page.getByTestId('excluded-items')).toContainText('Тройник DN160/110 45°');
    await expect(page.getByTestId('excluded-items')).toContainText('вы отказались от замены');
    await expect(page.getByTestId('invoice-card')).toContainText('DEMO-853933');
  });

  test('смешанное согласование: исключённая позиция уже видна, замена ещё ждёт решения', async ({
    page,
  }) => {
    await page.goto('./?state=awaiting_approval_mixed');

    await expect(page.getByTestId('state-description')).toHaveText(
      'По 1 позиции точного совпадения нет — предлагаем аналог. По 1 позиции товар и замену подобрать не удалось — она не войдёт в заказ.',
    );
    await expect(page.getByRole('status')).toContainText('Нужно согласовать замену');
    await expect(page.getByTestId('excluded-items')).toContainText('Клапан обратный DN110');
    await expect(page.getByTestId('excluded-items')).toContainText(
      'не удалось подобрать товар и замену',
    );
    await expect(page.getByTestId('substitution-item')).toContainText('DEMO-010');
    await expect(page.getByTestId('approve-substitution')).toBeVisible();
    await expect(page.getByTestId('exclude-substitution')).toBeVisible();
    await expect(page.getByTestId('totals-note')).toContainText(
      'Замена не входит в итог, пока вы её не согласуете. 1 позиция уже исключена: товар и замена не найдены.',
    );
    await expect(page.getByTestId('invoice-download')).toHaveCount(0);
    await expect(page.getByTestId('order-total')).toContainText('114 544');
  });

  test('смешанное согласование: принятая замена оставляет девятую позицию исключённой', async ({
    page,
  }) => {
    await page.goto('./?state=awaiting_approval_mixed');

    await page.getByTestId('approve-substitution').click();

    await expect(page).toHaveURL(/state=proposal_ready_mixed_approved/);
    await expect(page.getByTestId('order-total')).toContainText('131 744');
    await expect(page.getByTestId('items-table').locator('tbody tr')).toHaveCount(9);
    await expect(page.getByTestId('excluded-items')).toContainText('Клапан обратный DN110');
    await expect(page.getByTestId('invoice-card')).toContainText('DEMO-853933-3');
    await expect(page.getByTestId('approval-panel')).toHaveCount(0);
  });

  test('смешанное согласование: отказ оставляет две причины исключения', async ({ page }) => {
    await page.goto('./?state=awaiting_approval_mixed');

    await page.getByTestId('exclude-substitution').click();

    await expect(page).toHaveURL(/state=proposal_ready_mixed_declined/);
    await expect(page.getByTestId('order-total')).toContainText('114 544');
    await expect(page.getByTestId('items-table').locator('tbody tr')).toHaveCount(8);
    await expect(page.getByTestId('excluded-items')).toContainText('Клапан обратный DN110');
    await expect(page.getByTestId('excluded-items')).toContainText(
      'не удалось подобрать товар и замену',
    );
    await expect(page.getByTestId('excluded-items')).toContainText('Тройник DN160/110 45°');
    await expect(page.getByTestId('excluded-items')).toContainText('вы отказались от замены');
    await expect(page.getByTestId('invoice-card')).toContainText('DEMO-853933-4');
  });

  test('ненайденный аналог и отказ покупателя — разные причины исключения', async ({ page }) => {
    await page.goto('./?state=proposal_ready');

    const excluded = page.getByTestId('excluded-items');

    await expect(excluded).toContainText('не удалось подобрать товар и замену');
    await expect(excluded).not.toContainText('отказались');

    await page.goto('./?state=proposal_ready_declined');

    await expect(excluded).toContainText('вы отказались от замены');
    await expect(excluded).not.toContainText('не удалось подобрать');
  });

  test('отмена не обещает продолжения: цепочки нет, есть объяснение', async ({ page }) => {
    await page.goto('./?state=cancelled');

    await expect(page.locator('ol[aria-label="Этапы обработки заявки"]')).toHaveCount(0);
    await expect(page.locator('li[aria-current="step"]')).toHaveCount(0);
    await expect(page.getByTestId('cancelled-notice')).toContainText('оформите новую');
  });
});
