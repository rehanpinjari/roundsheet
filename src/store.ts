import { useSyncExternalStore } from 'react';
import {
  emptyForm, isPaid, toSubmission, validate, visitInfo, VISITS, cashNeeded,
  type Form, type Network, type OfficerId, type Outcome, type PhoneVisit, type ServerRecord,
} from './model';

export interface State {
  /** bumps on Reset, so every open view returns to its start */
  epoch: number;
  network: Network;
  officer: OfficerId;
  /** what the officer's phone holds */
  phone: Record<string, PhoneVisit>;
  /** what the server and branch hold: one record per visit ID, never two */
  server: Record<string, ServerRecord>;
  /** the copy of the server records the phone has received; stale while offline */
  seen: Record<string, ServerRecord>;
  receiptSeq: number;
}

export type Action =
  | { type: 'chooseOutcome'; id: string; outcome: Outcome; removeAmount?: boolean }
  | { type: 'edit'; id: string; patch: Partial<Form> }
  | { type: 'submit'; id: string }
  | { type: 'send'; id: string }
  | { type: 'deliver'; id: string; attempt: number }
  | { type: 'correct'; id: string }
  | { type: 'cashReceived'; id: string }
  | { type: 'verify'; id: string }
  | { type: 'undoCash'; id: string; previous: number | null; arrivedAt: number }
  | { type: 'undoVerify'; id: string; arrivedAt: number }
  | { type: 'sendBack'; id: string; reason: string }
  | { type: 'network'; network: Network }
  | { type: 'officer'; officer: OfficerId }
  | { type: 'reset' };

export const SEND_MS = 1200;

export function canUndo(r: ServerRecord, kind: 'cash' | 'verify', arrivedAt: number) {
  if (r.arrivedAt !== arrivedAt) return false;
  return kind === 'verify' ? r.decision === 'verified' : r.decision === 'waiting' && r.cashReceived === r.submission.amount;
}

export function initialState(epoch = 0): State {
  const phone: State['phone'] = {};
  for (const v of VISITS) {
    phone[v.id] = { status: 'todo', form: emptyForm, submission: null, savedAt: null, failedAt: null, attempt: 0, sendingSince: null };
  }
  return { epoch, network: 'online', officer: 1, phone, server: {}, seen: {}, receiptSeq: 0 };
}

const editable = (s: State, id: string) => s.phone[id].status === 'todo' || s.phone[id].status === 'draft';

const setPhone = (s: State, id: string, patch: Partial<PhoneVisit>): State => ({
  ...s,
  phone: { ...s.phone, [id]: { ...s.phone[id], ...patch } },
});

const setServer = (s: State, id: string, patch: Partial<ServerRecord>): State => ({
  ...s,
  server: { ...s.server, [id]: { ...s.server[id], ...patch } },
});

/** Start a send, or keep the entry on the phone if there is no network. */
const startSending = (s: State, id: string, now: number): State =>
  s.network === 'offline'
    ? setPhone(s, id, { status: 'saved', sendingSince: null })
    : setPhone(s, id, { status: 'sending', sendingSince: now, attempt: s.phone[id].attempt + 1 });

/** The server upserts by visit ID, so a repeat delivery can never add a second row. */
function receive(s: State, id: string, now: number): State {
  const sub = s.phone[id].submission!;
  const prev = s.server[id];
  let receiptSeq = s.receiptSeq;
  let receipt = prev?.receipt ?? null;
  let cancelledReceipt = prev?.cancelledReceipt ?? null;
  const moneyChanged = !!prev && (prev.submission.amount !== sub.amount || prev.submission.mode !== sub.mode);

  if (!isPaid(sub.outcome)) {
    cancelledReceipt = receipt ?? cancelledReceipt;
    receipt = null;
  } else if (!receipt || moneyChanged) {
    cancelledReceipt = receipt ?? cancelledReceipt;
    receiptSeq += 1;
    receipt = `SAMPLE-${String(receiptSeq).padStart(4, '0')}`;
  }

  const record: ServerRecord = {
    id, submission: sub, arrivedAt: now, decision: 'waiting', decidedAt: null, sendBackReason: null,
    cashReceived: prev?.cashReceived ?? null, receipt, cancelledReceipt,
  };
  return setPhone({ ...s, receiptSeq, server: { ...s.server, [id]: record } }, id, { status: 'sent', sendingSince: null });
}

function apply(s: State, a: Action, now: number): State {
  switch (a.type) {
    case 'chooseOutcome': {
      if (!editable(s, a.id)) return s;
      const form = { ...s.phone[a.id].form };
      if (a.outcome === 'full') {
        if (form.amount === '' || form.prefilled) {
          form.amount = String(visitInfo(a.id).due);
          form.prefilled = true;
        }
      } else if (a.outcome === 'part') {
        // our own pre-fill is not the officer's entry, so it can go
        if (form.prefilled) {
          form.amount = '';
          form.prefilled = false;
        }
      } else if (form.amount !== '') {
        if (!a.removeAmount) return s;
        form.amount = '';
        form.prefilled = false;
      }
      form.outcome = a.outcome;
      return setPhone(s, a.id, { status: 'draft', form });
    }
    case 'edit': {
      if (!editable(s, a.id)) return s;
      return setPhone(s, a.id, { status: 'draft', form: { ...s.phone[a.id].form, ...a.patch } });
    }
    case 'submit': {
      const v = s.phone[a.id];
      // a second tap finds the visit no longer a draft and does nothing
      if (v.status !== 'draft' || !v.form.outcome || validate(v.form, visitInfo(a.id).due).length) return s;
      return startSending(setPhone(s, a.id, { submission: toSubmission(v.form, now), savedAt: now, failedAt: null }), a.id, now);
    }
    case 'send': {
      const status = s.phone[a.id].status;
      return status === 'saved' || status === 'failed' ? startSending(s, a.id, now) : s;
    }
    case 'deliver': {
      const v = s.phone[a.id];
      if (v.status !== 'sending' || v.attempt !== a.attempt) return s;
      if (s.network === 'offline') return setPhone(s, a.id, { status: 'saved', sendingSince: null });
      if (s.network === 'fail') {
        return { ...setPhone(s, a.id, { status: 'failed', failedAt: now, sendingSince: null }), network: 'online' };
      }
      return receive(s, a.id, now);
    }
    case 'correct': {
      const v = s.phone[a.id];
      if (v.status !== 'sent' || s.seen[a.id]?.decision !== 'sentback') return s;
      return setPhone(s, a.id, { status: 'draft' });
    }
    case 'cashReceived': {
      const r = s.server[a.id];
      if (!r || r.decision !== 'waiting' || r.submission.mode !== 'Cash') return s;
      return setServer(s, a.id, { cashReceived: r.submission.amount });
    }
    case 'verify': {
      const r = s.server[a.id];
      if (!r || r.decision !== 'waiting' || cashNeeded(r)) return s;
      return setServer(s, a.id, { decision: 'verified', decidedAt: now });
    }
    // an undo applies only to the version that was acted on, and only while nothing has happened since
    case 'undoCash': {
      const r = s.server[a.id];
      if (!r || !canUndo(r, 'cash', a.arrivedAt)) return s;
      return setServer(s, a.id, { cashReceived: a.previous });
    }
    case 'undoVerify': {
      const r = s.server[a.id];
      if (!r || !canUndo(r, 'verify', a.arrivedAt)) return s;
      return setServer(s, a.id, { decision: 'waiting', decidedAt: null });
    }
    case 'sendBack': {
      const r = s.server[a.id];
      const reason = a.reason.trim();
      if (!r || r.decision !== 'waiting' || !reason) return s;
      return setServer(s, a.id, { decision: 'sentback', decidedAt: now, sendBackReason: reason });
    }
    case 'network': {
      let next: State = { ...s, network: a.network };
      if (a.network !== 'offline') {
        for (const v of VISITS) if (next.phone[v.id].status === 'saved') next = startSending(next, v.id, now);
      }
      return next;
    }
    case 'officer':
      return { ...s, officer: a.officer };
    case 'reset':
      return initialState(s.epoch + 1);
  }
}

export function reduce(s: State, a: Action, now = Date.now()): State {
  const next = apply(s, a, now);
  // the phone receives branch decisions only while it has a network
  return next.network === 'offline' || next.seen === next.server ? next : { ...next, seen: next.server };
}

/* ---- persistence and two-tab sync ---- */

const KEY = 'roundsheet-demo-v1';
const listeners = new Set<() => void>();
let cacheRaw: string | null = null;
let cache: State = initialState();

function read(): State {
  const raw = localStorage.getItem(KEY);
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    try {
      cache = raw ? (JSON.parse(raw) as State) : initialState();
    } catch {
      cache = initialState();
    }
  }
  return cache;
}

export function dispatch(a: Action) {
  const current = read();
  const next = reduce(current, a);
  if (next === current) return;
  localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) onChange();
  };
  listeners.add(onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export const useStore = () => useSyncExternalStore(subscribe, read);
