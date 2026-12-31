import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  back, branch, button, card, figure, keypad, network, phone, press, rows, sendBack, setAmount, signIn,
  submitPartPayment, toReview, typeAmount,
} from './helpers';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

const check = (page: Page) => button(phone(page), 'Check before sending');
const heading = (page: Page, name: string) => phone(page).getByRole('heading', { name });

/* ---- the seven paths in the brief ---- */

test('normal path: phone to branch and back', async ({ page }) => {
  await expect(branch(page).getByText('Nothing waiting at the branch')).toBeVisible();
  await expect(phone(page).getByText('₹21,400')).toBeVisible();
  await submitPartPayment(page);
  await expect(heading(page, 'Sent to the server')).toBeVisible();
  await expect(phone(page).getByText('SAMPLE-0001')).toBeVisible();
  await expect(phone(page).getByText(/^Waiting since \d\d:\d\d\./)).toBeVisible();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('₹3,000 · Cash');
  await expect(button(branch(page), 'Verify Customer A')).toBeDisabled();
  await button(branch(page), 'Mark cash received, Customer A').click();
  await button(branch(page), 'Verify Customer A').click();
  await expect(heading(page, 'Verified')).toBeVisible();
  await button(phone(page), 'Back to visits').click();
  await expect(card(page)).toContainText('Verified');
  await expect(phone(page).getByText('₹18,400')).toBeVisible();
  await expect(phone(page).getByText('1 of 6')).toBeVisible();
});

test('offline then online: kept on the phone, sent once', async ({ page }) => {
  await network(page, 'Offline');
  await submitPartPayment(page);
  await expect(heading(page, 'Saved on this phone')).toBeVisible();
  await expect(phone(page).getByText('Receipt not issued yet')).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
  await button(phone(page), 'Try sending now').click();
  await expect(phone(page).getByRole('alert')).toContainText('Still no network');
  await button(phone(page), 'Back to visits').click();
  await expect(card(page)).toContainText('Saved on phone, not sent');
  await network(page, 'Online');
  await expect(card(page)).toContainText('Waiting for branch check');
  await expect(rows(page)).toHaveCount(1);
});

test('fail once then retry: entry kept, one queue row', async ({ page }) => {
  await network(page, 'Fail once');
  await submitPartPayment(page);
  await expect(phone(page).getByRole('alert')).toContainText('Not sent, retry needed');
  await expect(phone(page).getByText('Paid part, Cash')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Online' })).toBeChecked();
  await expect(rows(page)).toHaveCount(0);
  await button(phone(page), 'Retry sending').dblclick();
  await expect(heading(page, 'Sent to the server')).toBeVisible();
  await expect(rows(page)).toHaveCount(1);
  await expect(phone(page).getByText('SAMPLE-0001')).toBeVisible();
});

test('amount above due: Continue stays off and says why', async ({ page }) => {
  await typeAmount(page, '30000');
  await expect(phone(page).getByRole('alert')).toHaveText('₹30,000 is more than the ₹4,500 due. Check the amount.');
  await expect(check(page)).toBeDisabled();
});

test('switch to "Not paid" after typing an amount', async ({ page }) => {
  await typeAmount(page, '3000');
  await back(page);
  const notPaid = button(phone(page), /^Not paid/);
  await notPaid.click();
  const dialog = page.getByRole('alertdialog', { name: 'Remove ₹3,000?' });
  await expect(button(dialog, 'Keep Paid part')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(dialog, /^Remove amount/)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(dialog, 'Keep Paid part')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(notPaid).toBeFocused();
  await expect(button(phone(page), /^Paid part/)).toContainText('₹3,000 entered');
  await button(phone(page), /^Paid part/).click();
  await expect(figure(page)).toHaveText('₹3,000');
  await back(page);
  await notPaid.click();
  await button(dialog, /^Remove amount/).click();
  await expect(heading(page, 'Not paid')).toBeVisible();
  await expect(keypad(page)).toHaveCount(0);
  await back(page);
  await button(phone(page), /^Paid part/).click();
  await expect(figure(page)).toHaveText('₹0');
});

test('send back then resubmit: same visit, one row, old receipt cancelled', async ({ page }) => {
  await submitPartPayment(page);
  await expect(rows(page)).toHaveCount(1);
  await button(branch(page), 'Mark cash received, Customer A').click();
  await button(branch(page), 'Send back Customer A').click();
  await button(branch(page), 'Send back to officer').click();
  await expect(branch(page).getByRole('alert')).toHaveText('Write a reason before sending back.');
  await expect(branch(page).getByLabel('Reason (the officer will see it)')).toBeFocused();
  await branch(page).getByLabel('Reason (the officer will see it)').fill('Amount does not match the cash');
  await button(branch(page), 'Send back to officer').click();
  await expect(heading(page, 'Sent back')).toBeVisible();
  await expect(phone(page).getByText('Amount does not match the cash')).toBeVisible();
  await button(phone(page), 'Correct and resubmit').click();
  await expect(figure(page)).toHaveText('₹3,000');
  await setAmount(page, '2500');
  await check(page).click();
  await expect(phone(page).getByText(/already has receipt SAMPLE-0001 for ₹3,000/)).toBeVisible();
  await button(phone(page), 'Submit visit').click();
  await expect(heading(page, 'Sent to the server')).toBeVisible();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('₹2,500 · Cash · SAMPLE-0002');
  await expect(phone(page).getByText('Cancelled receipt')).toBeVisible();
  await expect(rows(page)).toContainText('Branch holds ₹3,000 from the earlier version');
  await expect(button(branch(page), 'Verify Customer A')).toBeDisabled();
});

/** Tab forward until the target has focus, the way a keyboard user gets there. */
async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 80; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Keyboard could not reach ${target}`);
}

test('keyboard only: normal path', async ({ page }) => {
  await tabTo(page, card(page));
  await page.keyboard.press('Enter');
  await expect(heading(page, 'What happened?')).toBeFocused();
  await tabTo(page, button(phone(page), /^Paid part/));
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Paid part')).toBeFocused();
  await tabTo(page, keypad(page).getByRole('button', { name: '1', exact: true }));
  await page.keyboard.type('3000');
  await expect(figure(page)).toHaveText('₹3,000');
  await tabTo(page, check(page));
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Check before sending')).toBeFocused();
  await tabTo(page, button(phone(page), 'Submit visit'));
  await page.keyboard.press('Space');
  await expect(heading(page, 'Sent to the server')).toBeFocused();
  await expect(rows(page)).toHaveCount(1);
  await tabTo(page, button(branch(page), 'Mark cash received, Customer A'));
  await page.keyboard.press('Enter');
  await expect(button(branch(page), 'Verify Customer A')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Verified')).toBeVisible();
});

/* ---- the rest of the rules ---- */

test('correcting while offline keeps the earlier receipt in view', async ({ page }) => {
  await submitPartPayment(page);
  await expect(rows(page)).toHaveCount(1);
  await sendBack(page, 'Check the amount');
  await network(page, 'Offline');
  await button(phone(page), 'Correct and resubmit').click();
  await setAmount(page, '2500');
  await check(page).click();
  await button(phone(page), 'Submit visit').click();
  await expect(phone(page).getByText('SAMPLE-0001 for ₹3,000')).toBeVisible();
  await network(page, 'Online');
  await expect(phone(page).getByText('SAMPLE-0002')).toBeVisible();
  await expect(rows(page)).toHaveCount(1);
});

test('double tap on submit makes one record', async ({ page }) => {
  await toReview(page);
  await button(phone(page), 'Submit visit').dblclick();
  await expect(heading(page, 'Sent to the server')).toBeVisible();
  await expect(rows(page)).toHaveCount(1);
  await expect(phone(page).getByText('SAMPLE-0001')).toBeVisible();
});

test('part equal to due, full below due and zero keep Continue off', async ({ page }) => {
  await typeAmount(page, '4500');
  await expect(phone(page).getByRole('alert')).toContainText('Choose Paid in full');
  await button(phone(page), 'Change to Paid in full').click();
  await expect(heading(page, 'Paid in full')).toBeVisible();
  await setAmount(page, '4000');
  await expect(phone(page).getByRole('alert')).toContainText('Choose Paid part');
  await button(phone(page), 'Change to Paid part').click();
  await expect(figure(page)).toHaveText('₹4,000');
  await setAmount(page, '0');
  await expect(phone(page).getByRole('alert')).toContainText('above ₹0');
  await expect(check(page)).toBeDisabled();
});

test('"Paid in full" pre-fills an empty pad and never overwrites a typed amount', async ({ page }) => {
  await card(page).click();
  await button(phone(page), /^Paid in full/).click();
  await expect(figure(page)).toHaveText('₹4,500');
  await back(page);
  await button(phone(page), /^Paid part/).click();
  await expect(figure(page)).toHaveText('₹0');
  await press(page, '1200');
  await back(page);
  await button(phone(page), /^Paid in full/).click();
  await expect(figure(page)).toHaveText('₹1,200');
});

test('typing over the pre-fill replaces it, and rupees group as lakhs', async ({ page }) => {
  await card(page).click();
  await button(phone(page), /^Paid in full/).click();
  await press(page, '7');
  await expect(figure(page)).toHaveText('₹7');
  await setAmount(page, '100000');
  await expect(figure(page)).toHaveText('₹1,00,000');
});

for (const [outcome, label] of [['Not paid', 'Next visit date'], ['Will pay later', 'Promised date'], ['Customer not there', 'Next visit date']]) {
  test(`unpaid outcome: ${outcome}`, async ({ page }) => {
    await card(page).click();
    await button(phone(page), new RegExp(`^${outcome}`)).click();
    await expect(keypad(page)).toHaveCount(0);
    await check(page).click();
    await expect(phone(page).getByText('Choose a date.')).toBeVisible();
    await phone(page).getByLabel(label).fill('2020-01-01');
    await check(page).click();
    await expect(phone(page).getByText('Choose today or a later date.')).toBeVisible();
    await phone(page).getByLabel(label).fill('2027-02-01');
    if (outcome === 'Not paid') {
      await check(page).click();
      await expect(phone(page).getByText('Choose a reason.')).toBeVisible();
      await phone(page).getByRole('radio', { name: 'No money today' }).click();
    }
    await check(page).click();
    await button(phone(page), 'Submit visit').click();
    await expect(rows(page)).toContainText('01 Feb 2027');
    await expect(rows(page)).toContainText('Not cash');
    await expect(phone(page).getByText('Receipt')).toHaveCount(0);
    await button(branch(page), 'Verify Customer A').click();
    await expect(heading(page, 'Verified')).toBeVisible();
  });
}

test('UPI needs no cash step', async ({ page }) => {
  await typeAmount(page);
  await phone(page).getByRole('radio', { name: 'UPI' }).click();
  await check(page).click();
  await button(phone(page), 'Submit visit').click();
  await expect(rows(page)).toContainText('₹3,000 · UPI');
  await expect(button(branch(page), 'Mark cash received, Customer A')).toHaveCount(0);
  await expect(button(branch(page), 'Verify Customer A')).toBeEnabled();
});

test('a branch decision made while the phone is offline arrives on reconnect', async ({ page }) => {
  await submitPartPayment(page);
  await expect(rows(page)).toHaveCount(1);
  await network(page, 'Offline');
  await button(branch(page), 'Mark cash received, Customer A').click();
  await button(branch(page), 'Verify Customer A').click();
  await expect(phone(page).getByText(/^Waiting since/).first()).toBeVisible();
  await network(page, 'Online');
  await expect(heading(page, 'Verified')).toBeVisible();
});

test('two tabs stay in step', async ({ page, context }) => {
  const other = await context.newPage();
  await other.goto('/');
  await submitPartPayment(page);
  await expect(rows(other)).toHaveCount(1);
  await button(branch(other), 'Mark cash received, Customer A').click();
  await button(branch(other), 'Verify Customer A').click();
  await expect(heading(page, 'Verified')).toBeVisible();
  await expect(rows(page)).toHaveCount(1);
  await button(other, 'Reset').click();
  await expect(heading(page, 'Today’s visits')).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
});

test('a draft and a waiting visit survive a reload', async ({ page }) => {
  await typeAmount(page);
  await page.reload();
  await expect(card(page)).toContainText('Draft · not submitted');
  await card(page).click();
  await expect(figure(page)).toHaveText('₹3,000');
  await check(page).click();
  await button(phone(page), 'Submit visit').click();
  await page.reload();
  await expect(card(page)).toContainText('Waiting for branch check');
  await expect(rows(page)).toHaveCount(1);
});

test('empty states, record next and reset', async ({ page }) => {
  await signIn(page, 2);
  await expect(heading(page, 'No visits today')).toBeVisible();
  await signIn(page, 1);
  await button(phone(page), 'Record next visit').click();
  await expect(heading(page, 'What happened?')).toBeVisible();
  await back(page);
  await submitPartPayment(page);
  await expect(rows(page)).toHaveCount(1);
  await button(page, 'Reset').click();
  await expect(branch(page).getByText('Nothing waiting at the branch')).toBeVisible();
  await expect(card(page)).toContainText('Not visited');
});

test('status changes are announced and branch counts follow', async ({ page }) => {
  const live = page.locator('[data-live]');
  await expect(branch(page).getByText('0 waiting · 0 sent back · sample data')).toBeVisible();
  await submitPartPayment(page);
  await expect(live).toContainText('Customer A: Waiting for branch check');
  await expect(branch(page).getByText(/^1 waiting, oldest since \d\d:\d\d · 0 sent back/)).toBeVisible();
  await button(branch(page), 'Mark cash received, Customer A').click();
  await expect(live).toContainText('Cash marked received');
  await sendBack(page, 'Check the amount');
  await expect(branch(page).getByText('0 waiting · 1 sent back · sample data')).toBeVisible();
});

test('"Keep Paid part" returns to the amount, ready to carry on', async ({ page }) => {
  await typeAmount(page);
  await back(page);
  await button(phone(page), /^Not paid/).click();
  await button(page.getByRole('alertdialog'), 'Keep Paid part').click();
  await expect(heading(page, 'Paid part')).toBeFocused();
  await expect(figure(page)).toHaveText('₹3,000');
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Check before sending')).toBeVisible();
});

/* ---- typing on a real keyboard ---- */

test('the amount can be typed straight after choosing the outcome, and Enter continues', async ({ page }) => {
  await card(page).click();
  await button(phone(page), /^Paid part/).click();
  await page.keyboard.type('30009');
  await page.keyboard.press('Backspace');
  await expect(figure(page)).toHaveText('₹3,000');
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Check before sending')).toBeVisible();
});

test('Enter after typing on a pad key continues and adds no digit', async ({ page }) => {
  await card(page).click();
  await button(phone(page), /^Paid part/).click();
  await keypad(page).getByRole('button', { name: '1', exact: true }).focus();
  await page.keyboard.type('3000');
  await page.keyboard.press('Enter');
  await expect(phone(page).getByText('₹3,000 · Cash')).toBeVisible();
});

test('Enter on a pad key reached by Tab still presses that key', async ({ page }) => {
  await card(page).click();
  await button(phone(page), /^Paid part/).click();
  await page.keyboard.type('30');
  await page.keyboard.press('Tab');
  await keypad(page).getByRole('button', { name: '5', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(figure(page)).toHaveText('₹305');
});

test('Enter after clicking the keys continues and adds no digit', async ({ page }) => {
  await typeAmount(page);
  await page.keyboard.press('Enter');
  await expect(phone(page).getByText('₹3,000 · Cash')).toBeVisible();
});

test('on a laptop screen the whole keypad stays in view with every message showing', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  const padInView = () =>
    keypad(page).evaluate((el) => {
      const box = el.getBoundingClientRect();
      const area = el.closest('[data-scroll]')!.getBoundingClientRect();
      return box.top >= area.top - 1 && box.bottom <= area.bottom + 1;
    });
  await typeAmount(page, '4500');
  await expect(button(phone(page), 'Change to Paid in full')).toBeInViewport();
  expect(await padInView()).toBe(true);
  await setAmount(page, '30000');
  expect(await padInView()).toBe(true);
  await setAmount(page, '3000');
  await network(page, 'Offline');
  await expect(phone(page).getByText('No network. This will stay on this phone.')).toBeVisible();
  expect(await padInView()).toBe(true);
  await network(page, 'Online');
  await check(page).click();
  await button(phone(page), 'Submit visit').click();
  await sendBack(page, 'Amount does not match the cash');
  await button(phone(page), 'Correct and resubmit').click();
  await expect(phone(page).getByText('Amount does not match the cash')).toBeVisible();
  expect(await padInView()).toBe(true);
});

test('digits typed on the branch tab leave the amount alone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await typeAmount(page);
  await page.getByRole('tab', { name: /^Branch/ }).click();
  await page.keyboard.type('9');
  await page.getByRole('tab', { name: 'Officer' }).click();
  await expect(figure(page)).toHaveText('₹3,000');
});

/* ---- layout, privacy, automated accessibility ---- */

test('on a laptop screen the keypad and then the receipt are in view without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  const inView = (target: Locator) =>
    target.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const area = el.closest('[data-scroll]')!.getBoundingClientRect();
      return box.top >= area.top - 1 && box.bottom <= area.bottom + 1;
    });
  await typeAmount(page);
  expect(await inView(keypad(page))).toBe(true);
  await check(page).click();
  await button(phone(page), 'Submit visit').click();
  await expect(phone(page).getByText('SAMPLE-0001')).toBeVisible();
  expect(await inView(phone(page).getByText('SAMPLE-0001'))).toBe(true);
});

test('opening Assumptions does not squeeze the views', async ({ page }) => {
  // found by label, not role: behind an open panel the phone is rightly hidden from screen readers
  const height = () => page.locator('section[aria-label="Officer view (phone)"]').evaluate((el) => el.getBoundingClientRect().height);
  const before = await height();
  await button(page, 'Assumptions').click();
  await expect(page.getByRole('dialog', { name: 'Assumptions' })).toBeVisible();
  expect(await height()).toBe(before);
  await page.keyboard.press('Escape');
  await expect(button(page, 'Assumptions')).toBeFocused();
});

test('below 1100 px: Lime tabs, keyboard switching, place kept', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(page.getByRole('tab', { name: 'Officer' })).toHaveAttribute('aria-selected', 'true');
  await expect(branch(page)).toBeHidden();
  await submitPartPayment(page);
  await page.getByRole('tab', { name: 'Officer' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Branch (1 waiting)' })).toBeFocused();
  await expect(rows(page)).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(heading(page, 'Sent to the server')).toBeVisible();
  // widening the window keeps the officer where they were
  await page.setViewportSize({ width: 1366, height: 900 });
  await expect(heading(page, 'Sent to the server')).toBeVisible();
  await expect(rows(page)).toBeVisible();
});

for (const [name, width, height] of [['1100 wide', 1100, 800], ['200% zoom of 1366x768', 683, 384], ['320 wide', 320, 640]] as const) {
  test(`no sideways clipping at ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const overflow = () =>
      page.evaluate(() =>
        [document.documentElement, ...document.querySelectorAll('[data-scroll], [aria-label="Officer view (phone)"], [aria-label="Branch view (desktop)"], [data-slot="table-wrapper"]')]
          .filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.getAttribute('aria-label') || el.tagName),
      );
    expect(await overflow()).toEqual([]);
    await submitPartPayment(page);
    await expect(heading(page, 'Sent to the server')).toBeVisible();
    expect(await overflow()).toEqual([]);
    if (width < 1100) await page.getByRole('tab', { name: /^Branch/ }).click();
    await expect(rows(page)).toBeVisible();
    expect(await overflow()).toEqual([]);
  });
}

test('everything the officer or branch presses is at least 44 px high', async ({ page }) => {
  // Lime's segmented control (demo controls) and tabs are 40 px by design and are not measured here
  const small = () =>
    page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('[data-slot="button"], [data-slot="keypad-key"], button[data-slot="list-row"], label:has(input[type=radio]), input[type=date], textarea')]
        .filter((el) => el.offsetParent && el.getBoundingClientRect().height < 43.5)
        .map((el) => el.outerHTML.slice(0, 80)),
    );
  expect(await small()).toEqual([]);
  await typeAmount(page);
  expect(await small()).toEqual([]);
  await check(page).click();
  await button(phone(page), 'Submit visit').click();
  await expect(rows(page)).toHaveCount(1);
  expect(await small()).toEqual([]);
});

for (const [name, width, height] of [['390 wide', 390, 844], ['200% zoom of 1440x900', 720, 450]] as const) {
  test(`main button stays on screen at ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const onScreen = (name: string) => expect(button(phone(page), name)).toBeInViewport({ ratio: 1 });
    await onScreen('Record next visit');
    await card(page).click();
    await button(phone(page), /^Paid part/).click();
    await onScreen('Check before sending');
    await page.keyboard.type('3000');
    await check(page).click();
    await onScreen('Submit visit');
    await button(phone(page), 'Submit visit').click();
    await expect(heading(page, 'Sent to the server')).toBeVisible();
    await onScreen('Back to visits');
  });
}

test('no requests leave the machine', async ({ page }) => {
  const outside: string[] = [];
  page.on('request', (r) => {
    if (!/^(http:\/\/localhost:4173|data:)/.test(r.url())) outside.push(r.url());
  });
  await page.reload();
  await submitPartPayment(page);
  await expect(rows(page)).toHaveCount(1);
  expect(outside).toEqual([]);
});

test('axe finds no WCAG A or AA violations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const scan = async (state: string) => {
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(result.violations.map((v) => `${state}: ${v.id} ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
  };
  await scan('start');
  await card(page).click();
  await scan('outcome');
  await button(phone(page), /^Paid part/).click();
  await press(page, '30000');
  await scan('amount error');
  await back(page);
  await button(phone(page), /^Not paid/).click();
  await scan('confirm dialog');
  await page.keyboard.press('Escape');
  await button(phone(page), /^Paid part/).click();
  await setAmount(page, '3000');
  await check(page).click();
  await scan('review');
  await button(phone(page), 'Submit visit').click();
  await expect(rows(page)).toHaveCount(1);
  await scan('waiting');
  await button(branch(page), 'Send back Customer A').click();
  await scan('send back dialog');
  await button(branch(page), 'Cancel').click();
  await sendBack(page, 'Check the amount');
  await scan('sent back');
});
