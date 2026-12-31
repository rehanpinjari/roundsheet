/* What the officer's phone does, with no design in it. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  clock, day, isPaid, outcomeLabel, parseAmount, validate, visitInfo, visitStatus, VISITS,
  type FieldName, type Form, type Outcome, type ServerRecord, type Submission,
} from '../model';
import { dispatch, type State } from '../store';

export type Screen = { name: 'list' } | { name: 'outcome' | 'details' | 'review' | 'visit'; id: string };
export type NoticeTone = 'offline' | 'info' | 'waiting' | 'error' | 'success';
export interface Notice { key: string; tone: NoticeTone; role?: 'status' | 'alert'; body: ReactNode }
type Money = (n: number) => string;

export function useOfficerFlow(state: State, money: Money, initial: Screen = { name: 'list' }) {
  const [screen, setScreen] = useState<Screen>(initial);
  const [showErrors, setShowErrors] = useState(false);
  const [confirm, setConfirm] = useState<Outcome | null>(null);
  const [stillOffline, setStillOffline] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const userMoved = useRef(false);

  const go = (next: Screen) => {
    userMoved.current = true;
    setShowErrors(false);
    setStillOffline(false);
    setScreen(next);
  };

  const id = screen.name === 'list' ? '' : screen.id;
  const visit = id ? state.phone[id] : null;
  const seen = id ? state.seen[id] : undefined;
  // The visit can move on under an open screen (submit, or a second tab), so the screen follows the visit.
  const editing = visit?.status === 'todo' || visit?.status === 'draft';
  const name = !visit ? 'list'
    : !editing ? 'visit'
    : screen.name === 'outcome' || !visit.form.outcome ? 'outcome'
    : screen.name === 'visit' ? 'details'
    : screen.name;
  const info = id ? visitInfo(id) : null;
  const form = visit?.form;

  const screenKey = `${name}-${id}`;
  useEffect(() => {
    if (!userMoved.current) return;
    body.current?.scrollTo(0, 0);
    heading.current?.focus();
  }, [screenKey]);

  // if the button that had focus disappears because the visit moved on, keep focus in the phone
  const phase = visit ? `${visit.status}-${seen?.decision}` : '';
  useEffect(() => {
    if (userMoved.current && name === 'visit' && document.activeElement === document.body) heading.current?.focus();
  }, [phase, name]);

  useEffect(() => {
    if (state.network !== 'offline') setStillOffline(false);
  }, [state.network]);

  const errors = visit && info ? validate(visit.form, info.due) : [];
  const errorFor = (field: FieldName) => (showErrors ? errors.find((e) => e.field === field) : undefined);
  const offline = state.network === 'offline';

  const openVisit = (visitId: string) => {
    const v = state.phone[visitId];
    if (v.status === 'todo') go({ name: 'outcome', id: visitId });
    else if (v.status === 'draft') go({ name: v.form.outcome ? 'details' : 'outcome', id: visitId });
    else go({ name: 'visit', id: visitId });
  };

  const choose = (outcome: Outcome) => {
    if (!isPaid(outcome) && form!.amount !== '') {
      setConfirm(outcome);
      return;
    }
    dispatch({ type: 'chooseOutcome', id, outcome });
    go({ name: 'details', id });
  };

  const change = (patch: Partial<Form>) => {
    setShowErrors(false);
    dispatch({ type: 'edit', id, patch });
  };

  /** A pad press. A digit typed over the "Paid in full" pre-fill replaces it. */
  const padChange = (next: string) => {
    const replaced = form!.prefilled && next.length > form!.amount.length ? next.slice(-1) : next;
    change({ amount: replaced, prefilled: false });
  };

  const check = () => {
    if (errors.length) {
      setShowErrors(true);
      requestAnimationFrame(() => {
        const bad = body.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
        (bad?.getAttribute('role') === 'radiogroup' ? bad.querySelector<HTMLElement>('[role="radio"]') : bad)?.focus();
      });
      return;
    }
    go({ name: 'review', id });
  };

  const useSuggestion = (outcome: Outcome) => {
    setShowErrors(false);
    dispatch({ type: 'chooseOutcome', id, outcome });
    requestAnimationFrame(() => heading.current?.focus());
  };

  const title = name === 'list' ? 'Today’s visits'
    : name === 'outcome' ? 'What happened?'
    : name === 'details' ? outcomeLabel(form!.outcome!)
    : name === 'review' ? 'Check before sending'
    : visit!.status === 'saved' ? 'Saved on this phone'
    : visit!.status === 'sending' ? 'Sending…'
    : visit!.status === 'failed' ? 'Not sent'
    : seen?.decision === 'verified' ? 'Verified'
    : seen?.decision === 'sentback' ? 'Sent back'
    : 'Sent to the server';

  const sub = name === 'list' ? `Officer ${state.officer} · ${offline ? 'Offline' : 'Online'} · sample data`
    : name === 'review' ? `${info!.customer} · nothing is sent yet`
    : `${info!.customer} · ${money(info!.due)} due · sample`;

  const tone = name === 'review' ? 'review'
    : name !== 'visit' ? undefined
    : visit!.status === 'saved' ? 'offline'
    : visit!.status === 'sending' ? 'sending'
    : visit!.status === 'failed' || seen?.decision === 'sentback' ? 'error'
    : seen?.decision === 'verified' ? 'success'
    : 'waiting';

  const pending: Submission | null = name === 'review'
    ? {
        outcome: form!.outcome!,
        amount: isPaid(form!.outcome) ? parseAmount(form!.amount) : null,
        mode: isPaid(form!.outcome) ? form!.mode : null,
        reason: form!.outcome === 'unpaid' ? form!.reason : null,
        date: isPaid(form!.outcome) ? null : form!.outcome === 'later' ? form!.promisedDate : form!.nextDate,
        visitedAt: 0,
      }
    : name === 'visit' ? visit!.submission : null;

  const figure = pending && (pending.amount !== null
    ? { headline: money(pending.amount), note: `${outcomeLabel(pending.outcome)}, ${pending.mode}` }
    : { headline: outcomeLabel(pending.outcome), note: '' });

  const rows: [string, string][] = [];
  if (pending && info) {
    rows.push(['Customer', info.customer], ['Outcome', outcomeLabel(pending.outcome)]);
    if (pending.amount !== null) {
      rows.push(['Amount', `${money(pending.amount)} · ${pending.mode}`], ['Still due', money(Math.max(0, info.due - pending.amount))]);
    }
    if (pending.reason) rows.push(['Reason', pending.reason]);
    if (pending.date) rows.push([pending.outcome === 'later' ? 'Promised date' : 'Next visit', day(pending.date)]);
  }
  if (name === 'visit' && pending) {
    if (visit!.status === 'sent' && seen?.receipt) rows.push(['Receipt', seen.receipt]);
    // a corrected version is still on its way; the customer holds the earlier receipt
    else if (seen?.receipt) rows.push(['Earlier receipt', `${seen.receipt} for ${money(seen.submission.amount!)}`]);
    else if (isPaid(pending.outcome)) rows.push(['Receipt', 'Receipt not issued yet']);
    if (seen?.cancelledReceipt) rows.push(['Cancelled receipt', seen.cancelledReceipt]);
  }

  const notices: Notice[] = [];
  if (offline && name !== 'visit') {
    notices.push({ key: 'net', tone: 'offline', body: 'No network. Visits you submit stay on this phone until it is back.' });
  }
  if (editing && seen?.decision === 'sentback') {
    notices.push({ key: 'fix', tone: 'error', body: <><strong>Sent back:</strong> {seen.sendBackReason}</> });
  }
  if (name === 'visit') {
    if (visit!.status === 'saved') {
      notices.push({ key: 'saved', tone: 'offline', role: 'status', body: <>No network. This visit is saved on your phone and is <strong>not sent yet</strong>. It will send when you are back online.</> });
    }
    if (stillOffline) notices.push({ key: 'still', tone: 'offline', role: 'alert', body: 'Still no network. Nothing was sent.' });
    if (visit!.status === 'sending') notices.push({ key: 'sending', tone: 'info', body: 'Saved on this phone. Sending to the server.' });
    if (visit!.status === 'failed') {
      notices.push({ key: 'failed', tone: 'error', role: 'alert', body: <><strong>Not sent, retry needed.</strong> The server did not answer at {clock(visit!.failedAt!)}. Your entry is safe on this phone. Do not enter it again.</> });
    }
    if (visit!.status === 'sent' && seen?.decision === 'waiting') {
      notices.push({ key: 'wait', tone: 'waiting', body: `Waiting since ${clock(seen.arrivedAt)}. It reached the server; the branch has not checked it yet.` });
    }
    if (visit!.status === 'sent' && seen?.decision === 'verified') {
      notices.push({ key: 'ok', tone: 'success', body: `The branch verified this visit at ${clock(seen.decidedAt!)}.` });
    }
    if (visit!.status === 'sent' && seen?.decision === 'sentback') {
      notices.push({ key: 'back', tone: 'error', body: <><strong>Sent back at {clock(seen.decidedAt!)}:</strong> {seen.sendBackReason}</> });
    }
  }

  const trail = name === 'visit' ? trailSteps(visit!, seen) : [];

  const cards = VISITS.map((v) => {
    const p = state.phone[v.id];
    const submitted = p.submission && p.status !== 'draft' ? p.submission : null;
    return { ...v, submitted, status: visitStatus(p, state.seen[v.id]) };
  });

  const typed = () => {
    const n = parseAmount(form!.amount);
    return n === null ? `“${form!.amount}”` : money(n);
  };
  const dueHint = () => {
    const n = parseAmount(form!.amount);
    return n !== null && n > 0 && n < info!.due ? `${money(info!.due - n)} will still be due.` : undefined;
  };

  const sheet = confirm && {
    title: parseAmount(form!.amount) === null ? 'Remove the amount you typed?' : `Remove ${money(parseAmount(form!.amount)!)}?`,
    text: `“${outcomeLabel(confirm)}” has no amount. If the customer gave you any money, keep “${outcomeLabel(form!.outcome!)}”.`,
    keep: `Keep ${outcomeLabel(form!.outcome!)}`,
    remove: `Remove amount, mark ${outcomeLabel(confirm)}`,
  };

  return {
    name, id, visit, seen, info, form, editing, offline, heading, body,
    title, sub, tone, figure, rows, notices, trail, cards, errorFor, typed, dueHint, sheet,
    openVisit, choose, change, padChange, check, useSuggestion,
    /** what is wrong with the amount as it stands; the keypad screen shows it while typing */
    amountProblem: errors.find((e) => e.field === 'amount'),
    /** earlier receipt that a correction may cancel */
    heldReceipt: name === 'review' && seen?.receipt ? { number: seen.receipt, amount: money(seen.submission.amount!) } : null,
    countCash: name === 'review' && isPaid(form!.outcome) && form!.mode === 'Cash',
    back: name === 'outcome' ? () => go({ name: 'list' })
      : name === 'details' ? () => go({ name: 'outcome', id })
      : name === 'review' ? () => go({ name: 'details', id })
      : null,
    toList: () => go({ name: 'list' }),
    toOutcome: () => go({ name: 'outcome', id }),
    toDetails: () => go({ name: 'details', id }),
    /** Escape: close the dialog and stay, with focus back on what opened it */
    keepAmount: () => setConfirm(null),
    /** "Keep Paid part": back to the amount, ready to carry on */
    keepAndContinue: () => {
      setConfirm(null);
      requestAnimationFrame(() => go({ name: 'details', id }));
    },
    removeAmount: () => {
      const outcome = confirm!;
      setConfirm(null);
      dispatch({ type: 'chooseOutcome', id, outcome, removeAmount: true });
      // let the sheet close and hand focus back before the screen changes
      requestAnimationFrame(() => go({ name: 'details', id }));
    },
    submit: () => {
      userMoved.current = true;
      dispatch({ type: 'submit', id });
      setScreen({ name: 'visit', id });
    },
    tryNow: () => {
      setStillOffline(offline);
      dispatch({ type: 'send', id });
    },
    retry: () => dispatch({ type: 'send', id }),
    correct: () => {
      dispatch({ type: 'correct', id });
      go({ name: 'details', id });
    },
  };
}

function trailSteps(visit: State['phone'][string], seen: ServerRecord | undefined) {
  const reached = visit.status === 'sent' && seen;
  return [
    { label: 'Saved on phone', detail: `Done ${clock(visit.savedAt!)}`, done: true },
    { label: 'Reached server', detail: reached ? `Done ${clock(seen.arrivedAt)}` : visit.status === 'sending' ? 'Sending' : 'Not yet', done: !!reached },
    {
      label: 'Branch check',
      detail: !reached ? 'Not started'
        : seen.decision === 'verified' ? `Verified ${clock(seen.decidedAt!)}`
        : seen.decision === 'sentback' ? `Sent back ${clock(seen.decidedAt!)}`
        : `Waiting since ${clock(seen.arrivedAt)}`,
      done: !!reached && seen.decision === 'verified',
    },
  ];
}
