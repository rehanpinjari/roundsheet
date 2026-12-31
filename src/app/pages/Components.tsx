/* The Lime components this demo uses, rendered from the installed code, with how they behave here. */
import '@fontsource-variable/hanken-grotesk';
import { useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/components/lime/styles.css';
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger } from '@/components/lime/ui/alert-dialog';
import { Avatar } from '@/components/lime/ui/avatar';
import { Badge } from '@/components/lime/ui/badge';
import { Button } from '@/components/lime/ui/button';
import { Empty, EmptyDescription, EmptyTitle } from '@/components/lime/ui/empty';
import { Field, FieldError, FieldLabel } from '@/components/lime/ui/field';
import { Input } from '@/components/lime/ui/input';
import { Keypad } from '@/components/lime/ui/keypad';
import { List, ListItem } from '@/components/lime/ui/list';
import { Progress } from '@/components/lime/ui/progress';
import { ToastProvider, useToast } from '@/components/lime/ui/toast';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/lime/ui/table';
import { LimePortalProvider } from '@/lib/lime/portal';
import { BADGE, Choices, Notice, rupees } from '../parts';
import type { Tone } from '../../model';

const STATES: [Tone, string][] = [
  ['neutral', 'Not visited'], ['info', 'Sending'], ['offline', 'Saved on phone, not sent'],
  ['error', 'Not sent, retry needed'], ['waiting', 'Waiting for branch check'], ['success', 'Verified'],
];

function Spec({ name, notes, children }: { name: string; notes: string[]; children: ReactNode }) {
  return (
    <section aria-label={name} className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{name}</h2>
      <div className="flex flex-wrap items-start gap-8">
        <div className="flex w-full max-w-sm flex-col gap-3">{children}</div>
        <ul className="flex w-full max-w-sm list-disc flex-col gap-1 ps-5 text-sm">{notes.map((n) => <li key={n}>{n}</li>)}</ul>
      </div>
    </section>
  );
}

function ToastExample() {
  const toast = useToast();
  return (
    <Button size="lg" variant="secondary" onClick={() => toast.show({
      title: 'Verified Customer A, ₹3,000',
      action: { label: 'Undo', onClick: () => toast.show({ title: 'Verification undone for Customer A' }) },
    })}>Show the message</Button>
  );
}

function Page() {
  const [typed, setTyped] = useState('');
  const [mode, setMode] = useState('Cash');
  const [open, setOpen] = useState(false);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 bg-page px-4 py-6 text-fg">
      <header className="flex flex-col gap-2">
        <a className="flex min-h-12 w-fit items-center font-medium underline underline-offset-4" href="./index.html">Back to the demo</a>
        <h1 className="text-2xl leading-tight font-semibold tracking-tight">Components</h1>
        <p className="text-sm text-fg-2">All from Lime, except the message box, which Lime does not have. Colour supports a written status and never replaces it.</p>
      </header>

      <Spec name="Button" notes={[
        'One lime primary per screen: the next step.',
        'Secondary, ghost and link for everything else.',
        'On the amount screen it stays off until the amount is valid, with the reason under the figure.',
      ]}>
        <Button size="lg">Submit visit</Button>
        <Button size="lg" variant="secondary">Edit</Button>
        <Button size="lg" variant="outline">Send back</Button>
        <Button size="lg" variant="secondary" disabled>Check before sending</Button>
      </Spec>

      <Spec name="Keypad" notes={[
        'The amount step. The figure sits above it and is read out on every change.',
        'No phone keyboard opens. With focus on a key, a real keyboard types too.',
        'A digit typed over the “Paid in full” pre-fill replaces it.',
      ]}>
        <output aria-live="polite" aria-label="Amount received" className="self-center text-3xl font-semibold tabular-nums">{rupees(Number(typed || 0))}</output>
        <Keypad className="mx-auto" value={typed} onValueChange={setTyped} />
      </Spec>

      <Spec name="Radio" notes={['How it was paid, and why it was not.', 'The whole 48px label can be pressed.']}>
        <Choices label="How was it paid?" value={mode} options={[{ id: 'Cash', label: 'Cash' }, { id: 'UPI', label: 'UPI' }, { id: 'Cheque', label: 'Cheque' }]} onChange={setMode} />
      </Spec>

      <Spec name="Field" notes={['A label above, never a placeholder as the label.', 'The error is tied to the field and announced.']}>
        <Field name="date" invalid>
          <FieldLabel>Next visit date</FieldLabel>
          <Input type="date" size="lg" />
          <FieldError match>Choose a date.</FieldError>
        </Field>
      </Spec>

      <Spec name="Badge" notes={['The same six words on the card, the queue and the announcements.', '“Waiting since” shows when the server got it. No finish time is promised.']}>
        <div className="flex flex-wrap gap-2">{STATES.map(([tone, text]) => <Badge key={tone} variant={BADGE[tone]}>{text}</Badge>)}</div>
      </Spec>

      <Spec name="Message" notes={['Composed from Lime tokens: Lime has no banner.', 'Says what happened and what to do. Failures are announced as alerts.']}>
        <Notice tone="offline">No network. Visits you submit stay on this phone until it is back.</Notice>
        <Notice tone="error">Not sent, retry needed. Your entry is safe on this phone.</Notice>
        <Notice tone="success">The branch verified this visit.</Notice>
      </Spec>

      <Spec name="List and progress" notes={['One action per row: the whole row opens the visit.', 'Amounts in rows are plain text, so the column stays quiet.']}>
        <Progress value={1} max={6} label="Visits recorded" valueText="1 of 6" />
        <List>
          <ListItem leading={<Avatar name="Customer A" />} title="Customer A" description="Not visited" trailing="₹4,500 due" onClick={() => {}} />
        </List>
      </Spec>

      <Spec name="Table" notes={['Oldest first, one row per visit ID.', 'A narrow queue shows one card per visit instead.']}>
        <Table>
          <TableCaption className="sr-only">Example queue row</TableCaption>
          <TableHeader><TableRow><TableHead scope="col">Visit</TableHead><TableHead scope="col">Recorded</TableHead><TableHead scope="col">Status</TableHead></TableRow></TableHeader>
          <TableBody><TableRow><TableCell>Customer A</TableCell><TableCell>Paid part · ₹3,000</TableCell><TableCell><Badge variant="warn">Waiting since 11:02</Badge></TableCell></TableRow></TableBody>
        </Table>
      </Spec>

      <Spec name="Alert dialog" notes={['Asked before anything typed is removed.', 'Focus stays inside, Escape keeps the amount, focus returns to what opened it.']}>
        <AlertDialog open={open} onOpenChange={setOpen}>
          <AlertDialogTrigger render={<Button size="lg" variant="secondary" />}>Open the dialog</AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogTitle>Remove ₹3,000?</AlertDialogTitle>
            <AlertDialogDescription>“Not paid” has no amount. If the customer gave you any money, keep “Paid part”.</AlertDialogDescription>
            <div className="flex flex-col gap-2">
              <Button size="lg" variant="solid" onClick={() => setOpen(false)}>Keep Paid part</Button>
              <Button size="lg" variant="secondary" onClick={() => setOpen(false)}>Remove amount, mark Not paid</Button>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      </Spec>

      <Spec name="Toast" notes={[
        'After Verify and Mark cash received: the action happens at once, with 8 seconds to undo it.',
        'Hover or focus pauses the timer. F6 moves focus to the message. Only the last action can be undone.',
      ]}>
        <ToastExample />
      </Spec>

      <Spec name="Empty" notes={['Says what is missing and what will fill it.']}>
        <Empty>
          <EmptyTitle>Nothing waiting at the branch</EmptyTitle>
          <EmptyDescription>Submitted visits appear here as soon as they reach the server.</EmptyDescription>
        </Empty>
      </Spec>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <LimePortalProvider>
    <ToastProvider>
      <Page />
    </ToastProvider>
  </LimePortalProvider>,
);
