import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/* The "before" comparison and the components page. */

const axe = async (page: Page) => {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return result.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(' ')}`);
};

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('before: the typed amount survives "Not paid"', async ({ page }) => {
  await page.goto('/before.html');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Update feedback' }).click();
  const choose = async (status: string) => {
    await page.getByRole('combobox', { name: 'Status' }).click();
    await page.getByRole('option', { name: status, exact: true }).click();
  };
  await choose('Part paid');
  await page.getByLabel('Amount collected (₹)').fill('3000');
  await choose('Not paid');
  await expect(page.getByLabel('Amount collected (₹)')).toHaveValue('3000');
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await expect(page.getByText('Not paid · ₹3,000')).toBeVisible();
  await expect(page.getByText('My reconstruction from one public app review.')).toBeVisible();
});

test('components page renders each component without violations', async ({ page }) => {
  await page.goto('/components.html');
  for (const name of ['Button', 'Keypad', 'Radio', 'Field', 'Badge', 'Message', 'List and progress', 'Table', 'Alert dialog', 'Toast', 'Empty']) {
    await expect(page.getByRole('region', { name, exact: true })).toBeVisible();
  }
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Open the dialog' }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Open the dialog' })).toBeFocused();
});
