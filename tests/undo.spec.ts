import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { branch, button, network, phone, rows, sendBack, setAmount, submitPartPayment } from './helpers';

/* Verify and Mark cash received act at once, with a Lime toast offering Undo. */

const undo = (page: Page) => page.getByRole('button', { name: 'Undo' });
const verify = (page: Page) => button(branch(page), 'Verify Customer A');
const markCash = (page: Page) => button(branch(page), 'Mark cash received, Customer A');
const heading = (page: Page, name: string) => phone(page).getByRole('heading', { name });
const toastTitle = (page: Page, text: string | RegExp) => page.locator('[data-slot="toast-title"]', { hasText: text });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await submitPartPayment(page);
  await expect(rows(page)).toHaveCount(1);
});

test('cash mark acts at once and can be undone', async ({ page }) => {
  await markCash(page).click();
  await expect(verify(page)).toBeEnabled();
  await expect(toastTitle(page, 'Marked ₹3,000 cash received from Customer A')).toBeVisible();
  await undo(page).click();
  await expect(verify(page)).toBeDisabled();
  await expect(markCash(page)).toBeFocused();
  await expect(rows(page)).toContainText('Not received');
  await expect(toastTitle(page, 'Cash mark undone for Customer A')).toBeVisible();
  await expect(undo(page)).toHaveCount(0);
  await expect(page.locator('[data-live]')).toContainText('Cash mark removed for Customer A');
});

test('verify acts at once and can be undone, on both sides', async ({ page }) => {
  await markCash(page).click();
  await verify(page).click();
  await expect(heading(page, 'Verified')).toBeVisible();
  await expect(toastTitle(page, 'Verified Customer A, ₹3,000')).toBeVisible();
  // the earlier message is still fading out for a moment
  await expect(undo(page)).toHaveCount(1);
  await undo(page).click();
  await expect(heading(page, 'Sent to the server')).toBeVisible();
  await expect(verify(page)).toBeEnabled();
  await expect(verify(page)).toBeFocused();
  await expect(branch(page).getByText(/^1 waiting/)).toBeVisible();
  await expect(rows(page)).toHaveCount(1);
  // the cash mark stays, and its older Undo does not come back
  await expect(rows(page)).toContainText('Received ₹3,000');
  await expect(toastTitle(page, 'Verification undone for Customer A')).toBeVisible();
  await expect(undo(page)).toHaveCount(0);
});

test('undo puts back the cash held from an earlier version', async ({ page }) => {
  await markCash(page).click();
  await sendBack(page, 'Check the amount');
  await button(phone(page), 'Correct and resubmit').click();
  await setAmount(page, '2500');
  await button(phone(page), 'Check before sending').click();
  await button(phone(page), 'Submit visit').click();
  await expect(rows(page)).toContainText('Branch holds ₹3,000 from the earlier version');
  await markCash(page).click();
  await undo(page).click();
  await expect(rows(page)).toContainText('Branch holds ₹3,000 from the earlier version');
  await expect(verify(page)).toBeDisabled();
});

test('keyboard: F6 reaches Undo', async ({ page }) => {
  await markCash(page).focus();
  await page.keyboard.press('Enter');
  await expect(verify(page)).toBeFocused();
  await page.keyboard.press('F6');
  await page.keyboard.press('Tab');
  for (let i = 0; i < 4; i++) {
    if (await undo(page).evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await expect(undo(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(verify(page)).toBeDisabled();
  await expect(markCash(page)).toBeFocused();
});

test('the message closes itself after 8 seconds and the result stays', async ({ page }) => {
  await markCash(page).click();
  await expect(undo(page)).toBeVisible();
  await page.waitForTimeout(6000);
  await expect(undo(page)).toBeVisible();
  await expect(undo(page)).toHaveCount(0, { timeout: 5000 });
  await expect(rows(page)).toContainText('Received ₹3,000');
});

test('Send back closes a pending Undo', async ({ page }) => {
  await markCash(page).click();
  await button(branch(page), 'Send back Customer A').click();
  await expect(undo(page)).toHaveCount(0);
});

test('an Undo goes away when another tab moves the visit on', async ({ page, context }) => {
  await markCash(page).click();
  await expect(undo(page)).toBeVisible();
  const other = await context.newPage();
  await other.goto('/');
  await verify(other).click();
  await expect(undo(page)).toHaveCount(0);
  await expect(heading(page, 'Verified')).toBeVisible();
});

test('an offline phone never hears of a verify that was undone', async ({ page }) => {
  await network(page, 'Offline');
  await markCash(page).click();
  await verify(page).click();
  // the earlier message is still fading out for a moment
  await expect(undo(page)).toHaveCount(1);
  await undo(page).click();
  await network(page, 'Online');
  await expect(heading(page, 'Sent to the server')).toBeVisible();
});

test('on a narrow screen the message is on screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('tab', { name: /^Branch/ }).click();
  await markCash(page).click();
  await expect(undo(page)).toBeInViewport({ ratio: 1 });
});

test('on a narrow screen the message does not follow you to the officer tab', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('tab', { name: /^Branch/ }).click();
  await markCash(page).click();
  await page.getByRole('tab', { name: 'Officer' }).click();
  await expect(undo(page)).toBeHidden();
  await page.getByRole('tab', { name: /^Branch/ }).click();
  await expect(undo(page)).toBeInViewport({ ratio: 1 });
});

test('no accessibility violations with the message showing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await markCash(page).click();
  await expect(undo(page)).toBeVisible();
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
});
