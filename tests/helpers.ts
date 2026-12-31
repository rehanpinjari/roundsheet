import { expect, type Locator, type Page } from '@playwright/test';

export const phone = (page: Page) => page.getByRole('region', { name: 'Officer view (phone)' });
export const branch = (page: Page) => page.getByRole('region', { name: 'Branch view (desktop)' });
export const card = (page: Page, id = 'V-001') => phone(page).locator(`button[data-visit="${id}"], [data-visit="${id}"] button`);
export const rows = (page: Page, id = 'V-001') => branch(page).locator(`[data-row="${id}"]`);
export const button = (scope: Page | Locator, name: string | RegExp) => scope.getByRole('button', { name });
export const figure = (page: Page) => phone(page).getByRole('status', { name: 'Amount received' });
export const keypad = (page: Page) => phone(page).getByRole('group', { name: 'Amount keypad' });
export const back = (page: Page) => button(phone(page), 'Back').click();
export const network = (page: Page, name: 'Online' | 'Offline' | 'Fail once') => page.getByRole('radio', { name }).click();
export const signIn = (page: Page, officer: 1 | 2) => page.getByRole('radio', { name: `Officer ${officer}` }).click();

export async function press(page: Page, keys: string) {
  for (const k of keys) await keypad(page).getByRole('button', { name: k === '.' ? 'Decimal point' : k, exact: true }).click();
}
/** Clear the pad, then type. */
export async function setAmount(page: Page, amount: string) {
  for (let i = 0; i < 8; i++) await keypad(page).getByRole('button', { name: 'Delete', exact: true }).click();
  await press(page, amount);
}
export async function typeAmount(page: Page, amount = '3000') {
  await card(page).click();
  await button(phone(page), /^Paid part/).click();
  await press(page, amount);
}
export async function toReview(page: Page, amount = '3000') {
  await typeAmount(page, amount);
  await button(phone(page), 'Check before sending').click();
  await expect(phone(page).getByRole('heading', { name: 'Check before sending' })).toBeVisible();
}
export async function submitPartPayment(page: Page, amount = '3000') {
  await toReview(page, amount);
  await button(phone(page), 'Submit visit').click();
}
export async function sendBack(page: Page, reason: string, customer = 'Customer A') {
  await button(branch(page), `Send back ${customer}`).click();
  await branch(page).getByLabel('Reason (the officer will see it)').fill(reason);
  await button(branch(page), 'Send back to officer').click();
}
