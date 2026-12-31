/* Version B: the branch queue, built from Lime. Behaviour is in flow/branch.ts, shared with version A. */
import { useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/lime/ui/badge';
import { Button } from '@/components/lime/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/lime/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/lime/ui/dialog';
import { Empty, EmptyDescription, EmptyTitle } from '@/components/lime/ui/empty';
import { Field, FieldError, FieldLabel } from '@/components/lime/ui/field';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/lime/ui/table';
import { Textarea } from '@/components/lime/ui/textarea';
import { ToastProvider, useToast } from '@/components/lime/ui/toast';
import { LimePortalProvider } from '@/lib/lime/portal';
import { describe, useBranch } from '../flow/branch';
import { useWide } from '../flow/shell';
import type { ServerRecord } from '../model';
import { canUndo, type State } from '../store';
import { rupees } from './parts';

/** Below this the queue reads as one card per visit; a table would need sideways scrolling. */
const TABLE_WIDTH = 720;

export function Branch({ state, active }: { state: State; active: boolean }) {
  // side by side, the message stays in the branch panel; on a narrow screen it sits at the bottom of the window
  const wide = useWide();
  // on a narrow screen behind the Officer tab it stays with this panel, so it never covers the officer's button
  return (
    <ToastProvider contained={wide || !active}>
      <Queue state={state} />
    </ToastProvider>
  );
}

type Undoable = { id: string; kind: 'cash' | 'verify'; arrivedAt: number; toast: string };

function Queue({ state }: { state: State }) {
  const b = useBranch(state);
  const toast = useToast();
  const pending = useRef<Undoable | null>(null);

  const forget = () => {
    pending.current = null;
    toast.close();
  };

  // act at once, then offer Undo. Earlier messages are closed first, so an old Undo can never come back.
  const offerUndo = (r: ServerRecord, kind: Undoable['kind'], title: string, undo: () => void, undone: string) => {
    toast.close();
    const id = toast.show({
      title,
      action: {
        label: 'Undo',
        onClick: () => {
          pending.current = null;
          undo();
          toast.show({ title: undone });
        },
      },
    });
    pending.current = { id: r.id, kind, arrivedAt: r.arrivedAt, toast: id };
  };

  const markCash = (r: ServerRecord) => {
    const d = describe(r, rupees);
    const previous = r.cashReceived;
    b.markCash(r.id);
    offerUndo(r, 'cash', `Marked ${rupees(r.submission.amount!)} cash received from ${d.customer}`,
      () => b.undoCash(r.id, previous, r.arrivedAt), `Cash mark undone for ${d.customer}`);
  };

  const verify = (r: ServerRecord) => {
    const d = describe(r, rupees);
    b.verify(r.id);
    offerUndo(r, 'verify', `Verified ${d.customer}, ${r.submission.amount !== null ? rupees(r.submission.amount) : d.outcome.toLowerCase()}`,
      () => b.undoVerify(r.id, r.arrivedAt), `Verification undone for ${d.customer}`);
  };

  // if the visit moves on by another route (another tab, a resubmit), its Undo goes away
  useEffect(() => {
    const p = pending.current;
    if (!p) return;
    const record = state.server[p.id];
    if (!record || !canUndo(record, p.kind, p.arrivedAt)) {
      pending.current = null;
      toast.close(p.toast);
    }
  }, [state.server, toast]);
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    const el = b.root.current!;
    const watch = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setNarrow(entry.contentRect.width < TABLE_WIDTH);
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [b.root]);

  // one lime action in the view: the next thing to do for the visit that has waited longest
  const actions = (r: ServerRecord, first: boolean) => {
    const d = describe(r, rupees);
    const strong = first ? 'primary' : 'solid';
    return (
      <div className="flex w-full flex-col gap-2">
        {d.needsCash && (
          <Button size="lg" variant={strong} data-action="cash" aria-label={`Mark cash received, ${d.customer}`} onClick={() => markCash(r)}>
            Mark cash received
          </Button>
        )}
        <Button size="lg" variant={strong} data-action="verify" disabled={d.needsCash} aria-label={`Verify ${d.customer}`} onClick={() => verify(r)}>
          Verify
        </Button>
        <Button size="lg" variant="outline" aria-label={`Send back ${d.customer}`} onClick={() => { forget(); b.openSendBack(r.id); }}>Send back</Button>
        {d.needsCash && <span className="text-sm text-fg-2">Verify after cash is received.</span>}
      </div>
    );
  };

  const statusOf = (r: ServerRecord) => (
    <div className="flex flex-col items-start gap-1">
      <Badge variant={r.decision === 'waiting' ? 'warn' : r.decision === 'verified' ? 'success' : 'danger'}>{describe(r, rupees).status}</Badge>
      {r.decision === 'sentback' && <span className="text-sm text-fg-2">{r.sendBackReason}</span>}
    </div>
  );

  const cashOf = (r: ServerRecord) => {
    const d = describe(r, rupees);
    return (
      <div className="flex flex-col">
        <span>{d.cash}</span>
        {d.cashWarning && <span className="font-medium text-danger-text">{d.cashWarning}</span>}
      </div>
    );
  };

  const queue = (records: ServerRecord[], caption: string, canAct: boolean) =>
    narrow ? (
      <div className="flex flex-col gap-3">
        {records.map((r, i) => {
          const d = describe(r, rupees);
          return (
            <Card key={r.id} variant="outline" data-row={r.id}>
              <CardHeader>
                <CardTitle>{d.customer}</CardTitle>
                <CardDescription>{d.who}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 text-sm">
                <span><span className="font-semibold">{d.outcome}</span> {d.detail}</span>
                {cashOf(r)}
                {statusOf(r)}
              </CardContent>
              {canAct && <CardFooter>{actions(r, i === 0)}</CardFooter>}
            </Card>
          );
        })}
      </div>
    ) : (
      <Table>
        <TableCaption className="sr-only">{caption}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Visit</TableHead>
            <TableHead scope="col">Recorded</TableHead>
            <TableHead scope="col">Cash</TableHead>
            <TableHead scope="col">Status</TableHead>
            {canAct && <TableHead scope="col">Actions</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {records.map((r, i) => {
            const d = describe(r, rupees);
            return (
              <TableRow key={r.id} data-row={r.id}>
                <TableCell className="py-3 align-top">
                  <span className="block font-semibold">{d.customer}</span>
                  <span className="text-fg-2">{d.who}</span>
                </TableCell>
                <TableCell className="py-3 align-top">
                  <span className="block font-semibold">{d.outcome}</span>
                  <span className="text-fg-2">{d.detail}</span>
                </TableCell>
                <TableCell className="py-3 align-top">{cashOf(r)}</TableCell>
                <TableCell className="py-3 align-top">{statusOf(r)}</TableCell>
                {canAct && <TableCell className="py-3 align-top">{actions(r, i === 0)}</TableCell>}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    );

  return (
    <section
      ref={b.root}
      aria-label="Branch view (desktop)"
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-sheet border border-line bg-page"
    >
      <LimePortalProvider>
        <div data-scroll role="group" aria-label="Queue" tabIndex={b.waiting.length === 0 ? 0 : undefined}
          className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-4 *:shrink-0">
          <header className="flex flex-col gap-1">
            <h2 ref={b.heading} tabIndex={-1} className="text-2xl leading-tight font-semibold tracking-tight">Waiting for branch check</h2>
            <p className="text-sm text-fg-2">{b.summary}</p>
          </header>

          {b.waiting.length === 0 ? (
            <Empty>
              <EmptyTitle>Nothing waiting at the branch</EmptyTitle>
              <EmptyDescription>Submitted visits appear here as soon as they reach the server.</EmptyDescription>
            </Empty>
          ) : queue(b.waiting, 'Visits waiting for branch check, oldest first', true)}

          {b.checked.length > 0 && (
            <section className="flex flex-col gap-3">
              <h3 className="text-lg font-semibold">Checked</h3>
              {queue(b.checked, 'Visits already checked', false)}
            </section>
          )}
          <p className="text-sm text-fg-2">Branch workflow is a guess: no evidence from branch staff was collected.</p>
        </div>

        <Dialog open={b.open} onOpenChange={(open) => { if (!open) b.close(); }}>
          <DialogContent size="sm" showClose={false}>
            <DialogHeader>
              <DialogTitle>Send back {b.targetName}?</DialogTitle>
            </DialogHeader>
            <Field name="reason" invalid={b.missing}>
              <FieldLabel>Reason (the officer will see it)</FieldLabel>
              <Textarea rows={3} required value={b.reason} onChange={(e) => b.typeReason(e.target.value)} />
              {b.missing && <FieldError match role="alert">Write a reason before sending back.</FieldError>}
            </Field>
            <div className="flex flex-col gap-2">
              <Button size="lg" onClick={b.confirmSendBack}>Send back to officer</Button>
              <Button size="lg" variant="secondary" onClick={b.close}>Cancel</Button>
            </div>
          </DialogContent>
        </Dialog>
      </LimePortalProvider>
    </section>
  );
}
