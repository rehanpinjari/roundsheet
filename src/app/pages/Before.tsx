/* "Before": two separate actions, where a typed amount survives "Not paid". A reconstruction, not a real app. */
import '@fontsource-variable/hanken-grotesk';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@/components/lime/styles.css';
import { Button } from '@/components/lime/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/lime/ui/field';
import { Input } from '@/components/lime/ui/input';
import { List, ListItem } from '@/components/lime/ui/list';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/lime/ui/select';
import { LimePortalProvider } from '@/lib/lime/portal';
import { MODES, parseAmount } from '../../model';
import { Choices, Notice, rupees } from '../parts';

const DUE = 4500;
const STATUSES = ['Paid', 'Part paid', 'Will pay later', 'Not paid', 'Customer not there'];
type Screen = 'home' | 'receipt' | 'feedback' | 'done';

function Before() {
  const [screen, setScreen] = useState<Screen>('home');
  const [receiptAmount, setReceiptAmount] = useState('');
  const [mode, setMode] = useState<string>('Cash');
  const [status, setStatus] = useState('');
  const [collected, setCollected] = useState('');
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState('');
  const [feedback, setFeedback] = useState('');
  const [done, setDone] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [screen]);

  const go = (next: Screen) => {
    moved.current = true;
    setError('');
    setScreen(next);
  };

  const amountError = (raw: string) => {
    const n = parseAmount(raw);
    if (n === null || n <= 0) return 'Enter the amount, in numbers.';
    return n > DUE ? `${rupees(n)} is more than the ${rupees(DUE)} due.` : '';
  };

  const sendReceipt = () => {
    const problem = amountError(receiptAmount);
    if (problem) return setError(problem);
    setReceipt(`${rupees(parseAmount(receiptAmount)!)} · ${mode}`);
    setDone('Receipt issued');
    go('done');
  };

  const sendFeedback = () => {
    const problem = !status ? 'Choose a status.' : status === 'Paid' || status === 'Part paid' ? amountError(collected) : '';
    if (problem) return setError(problem);
    const n = parseAmount(collected);
    // the flaw being shown: the amount is kept whatever the status says
    setFeedback(`${status} · ${n === null ? 'no amount' : rupees(n)}`);
    setDone('Submitted successfully');
    go('done');
  };

  const title = { home: 'Visit', receipt: 'Issue receipt', feedback: 'Update feedback', done: 'Done' }[screen];

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 bg-page px-4 py-6 text-fg">
      <header className="flex flex-col gap-2">
        <a className="flex min-h-12 w-fit items-center font-medium underline underline-offset-4" href="./index.html">Back to the demo</a>
        <h1 className="text-2xl leading-tight font-semibold tracking-tight">Before: two separate actions</h1>
        <p className="text-sm text-fg-2">My reconstruction from one public app review. It is not a real app, and not any lender’s or software company’s.</p>
      </header>
      <div className="flex flex-wrap items-start justify-center gap-8">
        <section aria-label="Reconstructed phone screens" className="flex min-h-160 w-full max-w-98 flex-col gap-4 rounded-sheet border border-line-strong p-4">
          <div className="flex flex-col items-start">
            {screen !== 'home' && <Button variant="link" onClick={() => go('home')}>Back</Button>}
            <h2 ref={heading} tabIndex={-1} className="text-xl leading-tight font-semibold tracking-tight">{title}</h2>
            <p className="text-sm text-fg-2">Customer A · {rupees(DUE)} due · sample</p>
          </div>
          {screen === 'home' && (
            <div className="flex flex-col gap-2">
              <Button size="lg" variant="secondary" onClick={() => go('receipt')}>Issue receipt</Button>
              <Button size="lg" variant="secondary" onClick={() => go('feedback')}>Update feedback</Button>
            </div>
          )}
          {screen === 'receipt' && (
            <>
              <Field name="receipt" invalid={Boolean(error)}>
                <FieldLabel>Amount received (₹)</FieldLabel>
                <Input size="lg" inputMode="decimal" value={receiptAmount} onChange={(e) => { setReceiptAmount(e.target.value); setError(''); }} />
                {error && <FieldError match role="alert">{error}</FieldError>}
              </Field>
              <Choices label="Payment mode" value={mode} options={MODES.map((m) => ({ id: m, label: m }))} onChange={setMode} />
              <Button size="lg" className="mt-auto" onClick={sendReceipt}>Submit receipt</Button>
            </>
          )}
          {screen === 'feedback' && (
            <>
              <Field name="status">
                <FieldLabel>Status</FieldLabel>
                <Select value={status} onValueChange={(value) => { setStatus(value as string); setError(''); }}>
                  <SelectTrigger size="lg" placeholder="Choose status" />
                  <SelectContent>
                    {STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field name="collected">
                <FieldLabel>Amount collected (₹)</FieldLabel>
                <Input size="lg" inputMode="decimal" value={collected} onChange={(e) => { setCollected(e.target.value); setError(''); }} />
              </Field>
              {error && <Notice tone="error" role="alert">{error}</Notice>}
              <Button size="lg" className="mt-auto" onClick={sendFeedback}>Submit</Button>
            </>
          )}
          {screen === 'done' && (
            <>
              <Notice tone="success" role="status">{done}</Notice>
              <Button size="lg" className="mt-auto" onClick={() => go('home')}>Done</Button>
            </>
          )}
        </section>
        <div className="flex w-full max-w-sm flex-col gap-4">
          <h2 className="text-lg font-semibold">What got stored</h2>
          <div role="status">
            <List variant="grouped">
              <ListItem title="Receipt" trailing={receipt || 'None'} />
              <ListItem title="Feedback" trailing={feedback || 'None'} />
            </List>
          </div>
          <h2 className="text-lg font-semibold">Try this</h2>
          <p className="text-sm">Open Update feedback, choose Part paid, type 3000, then change the status to Not paid and submit. The record now says both.</p>
          <p className="text-sm">The new flow asks “Remove ₹3,000?” and has one submit for the receipt and the feedback.</p>
        </div>
      </div>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <LimePortalProvider>
    <Before />
  </LimePortalProvider>,
);
