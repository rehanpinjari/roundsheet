export type Outcome = 'full' | 'part' | 'later' | 'unpaid' | 'absent';
export type Mode = 'Cash' | 'UPI' | 'Cheque';
export type Network = 'online' | 'offline' | 'fail';
export type OfficerId = 1 | 2;

export const OUTCOMES: { id: Outcome; label: string; hint: string }[] = [
  { id: 'full', label: 'Paid in full', hint: 'The whole due amount was received' },
  { id: 'part', label: 'Paid part', hint: 'Some money was received' },
  { id: 'later', label: 'Will pay later', hint: 'Add a promised date' },
  { id: 'unpaid', label: 'Not paid', hint: 'Add a reason and next visit date' },
  { id: 'absent', label: 'Customer not there', hint: 'Add the next visit date' },
];

export const MODES: Mode[] = ['Cash', 'UPI', 'Cheque'];

export const REASONS = ['No money today', 'Disputes the amount', 'Lost income', 'Other'];

/** Today's visits for Officer 1. Officer 2 has none, to show the empty state. */
export const VISITS = [
  { id: 'V-001', customer: 'Customer A', due: 4500 },
  { id: 'V-002', customer: 'Customer B', due: 2000 },
  { id: 'V-003', customer: 'Customer C', due: 3200 },
  { id: 'V-004', customer: 'Customer D', due: 1000 },
  { id: 'V-005', customer: 'Customer E', due: 4500 },
  { id: 'V-006', customer: 'Customer F', due: 6200 },
];

export const visitInfo = (id: string) => VISITS.find((v) => v.id === id)!;

export interface Form {
  outcome: Outcome | null;
  amount: string;
  /** true while the amount is the one "Paid in full" filled in and nobody has typed over it */
  prefilled: boolean;
  mode: Mode;
  reason: string;
  nextDate: string;
  promisedDate: string;
}

export const emptyForm: Form = {
  outcome: null, amount: '', prefilled: false, mode: 'Cash', reason: '', nextDate: '', promisedDate: '',
};

export interface Submission {
  outcome: Outcome;
  amount: number | null;
  mode: Mode | null;
  reason: string | null;
  date: string | null;
  visitedAt: number;
}

export type PhoneStatus = 'todo' | 'draft' | 'saved' | 'sending' | 'failed' | 'sent';

export interface PhoneVisit {
  status: PhoneStatus;
  form: Form;
  submission: Submission | null;
  savedAt: number | null;
  failedAt: number | null;
  attempt: number;
  sendingSince: number | null;
}

export type Decision = 'waiting' | 'verified' | 'sentback';

export interface ServerRecord {
  id: string;
  submission: Submission;
  arrivedAt: number;
  decision: Decision;
  decidedAt: number | null;
  sendBackReason: string | null;
  /** amount of cash the branch has marked as received, if any */
  cashReceived: number | null;
  receipt: string | null;
  cancelledReceipt: string | null;
}

export const isPaid = (o: Outcome | null) => o === 'full' || o === 'part';
export const outcomeLabel = (o: Outcome) => OUTCOMES.find((x) => x.id === o)!.label;

export const money = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });

export const clock = (t: number) =>
  new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });

export const day = (iso: string) =>
  new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

export const todayIso = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** Accepts 3000, 3,000, ₹3,000 and 3000.50. Anything else is not a number. */
export function parseAmount(raw: string): number | null {
  const s = raw.replace(/[,\s₹]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Number(s);
}

export type FieldName = 'amount' | 'reason' | 'nextDate' | 'promisedDate';
export interface FieldError {
  field: FieldName;
  message: string;
  /** the outcome to offer as a one-tap fix */
  suggest?: Outcome;
}

export function validate(form: Form, due: number, today = todayIso()): FieldError[] {
  const errors: FieldError[] = [];
  if (isPaid(form.outcome)) {
    const n = parseAmount(form.amount);
    if (n === null || n <= 0) {
      errors.push({ field: 'amount', message: 'Enter the amount received, in numbers, above ₹0.' });
    } else if (n > due) {
      errors.push({ field: 'amount', message: `${money(n)} is more than the ${money(due)} due. Check the amount.` });
    } else if (form.outcome === 'part' && n === due) {
      errors.push({ field: 'amount', message: 'That is the full amount due. Choose Paid in full.', suggest: 'full' });
    } else if (form.outcome === 'full' && n < due) {
      errors.push({ field: 'amount', message: `That is less than the ${money(due)} due. Choose Paid part.`, suggest: 'part' });
    }
    return errors;
  }
  if (form.outcome === 'unpaid' && !form.reason) errors.push({ field: 'reason', message: 'Choose a reason.' });
  const dateField = form.outcome === 'later' ? 'promisedDate' : 'nextDate';
  if (!form[dateField]) errors.push({ field: dateField, message: 'Choose a date.' });
  else if (form[dateField] < today) errors.push({ field: dateField, message: 'Choose today or a later date.' });
  return errors;
}

export function toSubmission(form: Form, visitedAt: number): Submission {
  const outcome = form.outcome!;
  const paid = isPaid(outcome);
  return {
    outcome,
    amount: paid ? parseAmount(form.amount) : null,
    mode: paid ? form.mode : null,
    reason: outcome === 'unpaid' ? form.reason : null,
    date: paid ? null : outcome === 'later' ? form.promisedDate : form.nextDate,
    visitedAt,
  };
}

/** Cash counts only if the branch marked the same amount that the visit now records. */
export const cashNeeded = (r: ServerRecord) => r.submission.mode === 'Cash' && r.cashReceived !== r.submission.amount;

export type Tone = 'neutral' | 'info' | 'waiting' | 'offline' | 'error' | 'success';

export function visitStatus(phone: PhoneVisit, seen: ServerRecord | undefined): { text: string; tone: Tone } {
  switch (phone.status) {
    case 'todo':
      return { text: 'Not visited', tone: 'neutral' };
    case 'draft':
      return seen?.decision === 'sentback'
        ? { text: 'Sent back · correction not submitted', tone: 'error' }
        : { text: 'Draft · not submitted', tone: 'neutral' };
    case 'saved':
      return { text: 'Saved on phone, not sent', tone: 'offline' };
    case 'sending':
      return { text: 'Sending', tone: 'info' };
    case 'failed':
      return { text: 'Not sent, retry needed', tone: 'error' };
    case 'sent':
      if (seen?.decision === 'verified') return { text: 'Verified', tone: 'success' };
      if (seen?.decision === 'sentback') return { text: 'Sent back', tone: 'error' };
      return { text: seen ? `Waiting for branch check · since ${clock(seen.arrivedAt)}` : 'Waiting for branch check', tone: 'waiting' };
  }
}

/** What a number pad key does to the typed amount. No leading zeros, one point, two decimals. */
export function pressKey(value: string, key: string, maxDigits = 7): string {
  if (key === 'delete') return value.slice(0, -1);
  const [whole, cents] = value.split('.');
  if (key === '.') return value.includes('.') ? value : `${value || '0'}.`;
  if (cents !== undefined) return cents.length >= 2 ? value : value + key;
  if (whole === '0') return key;
  return whole.length >= maxDigits ? value : value + key;
}
