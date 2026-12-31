import { expect, test, type Page } from '@playwright/test';
import { back, branch, button, card, network, phone, press, rows, sendBack, setAmount, signIn, submitPartPayment, toReview, typeAmount } from './helpers';

/* One image per state, for slides. Run with: npm run screenshots */

test.use({ viewport: { width: 1440, height: 980 }, deviceScaleFactor: 2 });

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
});

const file = (name: string) => `screenshots/${name}.png`;
// wait out Lime's short colour fades before taking the picture
const shot = async (page: Page, name: string, of: 'officer' | 'branch' | 'page') => {
  await page.waitForTimeout(250);
  const target = of === 'officer' ? phone(page) : of === 'branch' ? branch(page) : page;
  await target.screenshot({ path: file(name), animations: 'disabled' });
};
const check = (page: Page) => button(phone(page), 'Check before sending').click();

test('@shots normal path', async ({ page }) => {
  await shot(page, '00-side-by-side-start', 'page');
  await shot(page, '01-officer-visits', 'officer');
  await shot(page, '02-branch-empty', 'branch');
  await card(page).click();
  await shot(page, '03-outcome', 'officer');
  await button(phone(page), /^Paid part/).click();
  await press(page, '3000');
  await shot(page, '04-amount', 'officer');
  await check(page);
  await shot(page, '05-review', 'officer');
  await button(phone(page), 'Submit visit').click();
  await phone(page).screenshot({ path: file('06-sending') });
  await expect(rows(page)).toHaveCount(1);
  await shot(page, '07-sent-waiting', 'officer');
  await shot(page, '08-branch-cash-not-received', 'branch');
  await shot(page, '09-side-by-side-waiting', 'page');
  await button(branch(page), 'Mark cash received, Customer A').click();
  await shot(page, '10-branch-cash-received', 'branch');
  await button(branch(page), 'Verify Customer A').click();
  await shot(page, '12a-verified-with-undo', 'page');
  // the earlier message is still fading out for a moment
  await expect(page.locator('[data-slot="toast-close"]')).toHaveCount(1);
  await page.locator('[data-slot="toast-close"]').click();
  await shot(page, '11-officer-verified', 'officer');
  await shot(page, '12-branch-verified', 'branch');
});

test('@shots amount errors and the confirm dialog', async ({ page }) => {
  await typeAmount(page, '30000');
  await shot(page, '13-error-above-due', 'officer');
  await setAmount(page, '4500');
  await shot(page, '14-error-part-equals-due', 'officer');
  await button(phone(page), 'Change to Paid in full').click();
  await setAmount(page, '4000');
  await shot(page, '15-error-full-below-due', 'officer');
  await setAmount(page, '0');
  await shot(page, '16-error-zero', 'officer');
  await button(page, 'Reset').click();
  await typeAmount(page);
  await back(page);
  await button(phone(page), /^Not paid/).click();
  await shot(page, '17-confirm-remove-amount', 'page');
});

test('@shots unpaid outcomes', async ({ page }) => {
  for (const [name, outcome] of [['18-not-paid', /^Not paid/], ['19-will-pay-later', /^Will pay later/], ['20-customer-not-there', /^Customer not there/]] as const) {
    await button(page, 'Reset').click();
    await card(page).click();
    await button(phone(page), outcome).click();
    await shot(page, name, 'officer');
    await check(page);
    await shot(page, `${name}-errors`, 'officer');
  }
});

test('@shots offline and failed', async ({ page }) => {
  await network(page, 'Offline');
  await toReview(page);
  await shot(page, '21-offline-review', 'officer');
  await button(phone(page), 'Submit visit').click();
  await shot(page, '22-offline-saved', 'officer');
  await button(phone(page), 'Try sending now').click();
  await shot(page, '23-offline-still-no-network', 'officer');
  await button(page, 'Reset').click();
  await network(page, 'Fail once');
  await submitPartPayment(page);
  await expect(phone(page).getByRole('alert')).toBeVisible();
  await shot(page, '24-failed-retry', 'officer');
});

test('@shots send back and resubmit', async ({ page }) => {
  await submitPartPayment(page);
  await expect(rows(page)).toHaveCount(1);
  await button(branch(page), 'Mark cash received, Customer A').click();
  await button(branch(page), 'Send back Customer A').click();
  await button(branch(page), 'Send back to officer').click();
  await shot(page, '25-send-back-reason-required', 'page');
  await button(branch(page), 'Cancel').click();
  await sendBack(page, 'Amount does not match the cash');
  await shot(page, '26-officer-sent-back', 'officer');
  await shot(page, '27-branch-sent-back', 'branch');
  await button(phone(page), 'Back to visits').click();
  await shot(page, '28-visits-sent-back', 'officer');
  await card(page).click();
  await button(phone(page), 'Correct and resubmit').click();
  await shot(page, '29-correcting', 'officer');
  await setAmount(page, '2500');
  await check(page);
  await shot(page, '30-review-receipt-warning', 'officer');
  await button(phone(page), 'Submit visit').click();
  await expect(rows(page)).toContainText('SAMPLE-0002');
  await shot(page, '31-resubmitted', 'officer');
  await shot(page, '32-branch-old-cash-held', 'branch');
});

test('@shots empty day, assumptions, narrow tabs and the other pages', async ({ page }) => {
  await signIn(page, 2);
  await shot(page, '33-no-visits-today', 'officer');
  await page.getByRole('button', { name: 'Assumptions' }).click();
  await shot(page, '34-assumptions', 'page');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, 1);
  await shot(page, '35-narrow-officer-tab', 'page');
  await submitPartPayment(page);
  await page.getByRole('tab', { name: /^Branch/ }).click();
  await shot(page, '36-narrow-branch-tab', 'page');
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto('/before.html');
  await shot(page, '37-before', 'page');
  await page.goto('/components.html');
  await page.screenshot({ path: file('38-components'), fullPage: true });
});
