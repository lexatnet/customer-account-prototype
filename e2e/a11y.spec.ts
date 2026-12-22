import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const SERIOUS = new Set(['critical', 'serious']);

async function seriousViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();

  return results.violations
    .filter((violation) => SERIOUS.has(violation.impact ?? ''))
    .map((violation) => `${violation.id}: ${violation.help} (${violation.nodes.length})`);
}

test.describe('доступность', () => {
  test('основная страница без критичных нарушений', async ({ page }) => {
    await page.goto('./');

    expect(await seriousViolations(page)).toEqual([]);
  });

  test('состояние согласования без критичных нарушений', async ({ page }) => {
    await page.goto('./?state=awaiting_approval');

    expect(await seriousViolations(page)).toEqual([]);
  });

  test('смешанное согласование без критичных нарушений', async ({ page }) => {
    await page.goto('./?state=awaiting_approval_mixed');

    expect(await seriousViolations(page)).toEqual([]);
  });
});
