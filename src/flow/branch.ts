/* What the branch queue does, with no design in it. */
import { useRef, useState } from 'react';
import { cashNeeded, clock, day, isPaid, outcomeLabel, visitInfo, type ServerRecord } from '../model';
import { dispatch, type State } from '../store';

type Money = (n: number) => string;

export function useBranch(state: State) {
  const heading = useRef<HTMLHeadingElement>(null);
  const root = useRef<HTMLElement>(null);
  const [sendingBack, setSendingBack] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [missing, setMissing] = useState(false);

  const records = Object.values(state.server);
  const waiting = records.filter((r) => r.decision === 'waiting').sort((a, b) => a.arrivedAt - b.arrivedAt);
  const checked = records.filter((r) => r.decision !== 'waiting').sort((a, b) => b.decidedAt! - a.decidedAt!);
  const sentBack = checked.filter((r) => r.decision === 'sentback').length;
  const target = sendingBack ? state.server[sendingBack] : null;

  // counts from the live demo data only
  const summary = `${waiting.length} waiting${waiting.length ? `, oldest since ${clock(waiting[0].arrivedAt)}` : ''} · ${sentBack} sent back · sample data`;

  const focusLater = (selector: string | null) =>
    requestAnimationFrame(() => {
      const el = selector ? root.current?.querySelector<HTMLElement>(selector) : null;
      (el ?? heading.current)?.focus();
    });

  const close = () => {
    setSendingBack(null);
    setReason('');
    setMissing(false);
  };

  return {
    heading, root, waiting, checked, summary, reason, missing, close,
    open: target?.decision === 'waiting',
    targetName: target ? visitInfo(target.id).customer : '',
    openSendBack: setSendingBack,
    typeReason: (value: string) => {
      setReason(value);
      setMissing(false);
    },
    confirmSendBack: () => {
      if (!reason.trim()) {
        setMissing(true);
        requestAnimationFrame(() => root.current?.querySelector('textarea')?.focus());
        return;
      }
      dispatch({ type: 'sendBack', id: sendingBack!, reason });
      close();
      focusLater(null);
    },
    markCash: (id: string) => {
      dispatch({ type: 'cashReceived', id });
      focusLater(`[data-row="${id}"] [data-action="verify"]`);
    },
    verify: (id: string) => {
      dispatch({ type: 'verify', id });
      focusLater(null);
    },
    undoCash: (id: string, previous: number | null, arrivedAt: number) => {
      dispatch({ type: 'undoCash', id, previous, arrivedAt });
      focusLater(`[data-row="${id}"] [data-action="cash"]`);
    },
    undoVerify: (id: string, arrivedAt: number) => {
      dispatch({ type: 'undoVerify', id, arrivedAt });
      focusLater(`[data-row="${id}"] [data-action="verify"]`);
    },
  };
}

export function describe(r: ServerRecord, money: Money) {
  const s = r.submission;
  const current = s.mode === 'Cash' ? s.amount : null;
  const received = current !== null && r.cashReceived === current;
  return {
    customer: visitInfo(r.id).customer,
    who: `Officer 1 · ${r.id}`,
    outcome: outcomeLabel(s.outcome),
    detail: isPaid(s.outcome)
      ? `${money(s.amount!)} · ${s.mode} · ${r.receipt}`
      : `${s.reason ? `${s.reason} · ` : ''}${s.outcome === 'later' ? 'Promised' : 'Next visit'} ${day(s.date!)}`,
    needsCash: cashNeeded(r),
    cash: received ? `Received ${money(current!)}` : current !== null ? 'Not received' : 'Not cash',
    cashWarning: !received && r.cashReceived !== null ? `Branch holds ${money(r.cashReceived)} from the earlier version.` : '',
    status: r.decision === 'waiting' ? `Waiting since ${clock(r.arrivedAt)}`
      : r.decision === 'verified' ? `Verified ${clock(r.decidedAt!)}`
      : `Sent back ${clock(r.decidedAt!)}`,
  };
}
