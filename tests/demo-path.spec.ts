import { expect, test } from '@playwright/test';
import { back, branch, button, card, figure, phone, press, rows } from './helpers';

/* The demo path, end to end. This must never break. */

/* Pictures of each step: npm run screenshots */
for (const [tag, width, height] of [['1440', 1440, 900], ['390', 390, 844], ['zoom200', 720, 450]] as const) {
  test(`@shots demo path at ${tag}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const narrow = width < 1100;
    const shot = async (name: string) => {
      await page.waitForTimeout(300);
      await page.screenshot({ path: `screenshots/demo-path/${tag}-${name}.png` });
    };
    await page.goto('/');
    await shot('1-visits');
    await card(page).click();
    await button(phone(page), /^Paid part/).click();
    await page.keyboard.type('3000');
    await shot('2-typed-amount');
    await back(page);
    await button(phone(page), /^Not paid/).click();
    await shot('3-remove-question');
    await button(page.getByRole('alertdialog'), 'Keep Paid part').click();
    await shot('4-kept');
    await button(phone(page), 'Check before sending').click();
    await shot('5-review');
    await button(phone(page), 'Submit visit').click();
    await expect(phone(page).getByRole('heading', { name: 'Sent to the server' })).toBeVisible();
    await shot('6-sent');
    if (narrow) await page.getByRole('tab', { name: /^Branch/ }).click();
    await shot('7-queue');
    await button(branch(page), 'Mark cash received, Customer A').click();
    await shot('8-cash-received');
    await button(branch(page), 'Verify Customer A').click();
    await shot('9-verified');
    if (narrow) await page.getByRole('tab', { name: 'Officer' }).click();
    await button(phone(page), 'Back to visits').click();
    await shot('10-card-updated');
  });
}

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`demo path at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const narrow = width < 1100;
    const openTab = async (name: RegExp) => {
      if (narrow) await page.getByRole('tab', { name }).click();
    };
    await page.goto('/');

    await card(page).click();
    await button(phone(page), /^Paid part/).click();
    await press(page, '3000');
    await back(page);
    await button(phone(page), /^Not paid/).click();
    await button(page.getByRole('alertdialog', { name: 'Remove ₹3,000?' }), 'Keep Paid part').click();
    // back on the amount with what was typed still there
    await expect(phone(page).getByRole('heading', { name: 'Paid part' })).toBeVisible();
    await expect(figure(page)).toHaveText('₹3,000');
    await button(phone(page), 'Check before sending').click();
    await expect(phone(page).getByText('₹3,000 · Cash')).toBeVisible();
    await button(phone(page), 'Submit visit').click();
    await expect(phone(page).getByRole('heading', { name: 'Sent to the server' })).toBeVisible();

    await openTab(/^Branch/);
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page)).toContainText('₹3,000 · Cash');
    await button(branch(page), 'Mark cash received, Customer A').click();
    await button(branch(page), 'Verify Customer A').click();
    await expect(rows(page)).toContainText('Verified');

    await openTab(/^Officer/);
    await expect(phone(page).getByRole('heading', { name: 'Verified' })).toBeVisible();
    await button(phone(page), 'Back to visits').click();
    await expect(card(page)).toContainText('Verified');
    await expect(card(page)).toContainText('₹3,000');
  });
}
