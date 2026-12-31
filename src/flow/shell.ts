/* App-level behaviour shared by both versions. */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { visitInfo, visitStatus, VISITS } from '../model';
import type { State } from '../store';

const WIDE = typeof window === 'undefined' ? null : window.matchMedia('(min-width: 1100px)');

export const useWide = () =>
  useSyncExternalStore(
    (cb) => {
      WIDE!.addEventListener('change', cb);
      return () => WIDE!.removeEventListener('change', cb);
    },
    () => WIDE!.matches,
  );

/** One polite live region for every change of status. */
export function useAnnouncements(state: State) {
  const [message, setMessage] = useState('');
  const previous = useRef(state);
  useEffect(() => {
    const before = previous.current;
    previous.current = state;
    if (before.epoch !== state.epoch) {
      setMessage('Demo reset.');
      return;
    }
    const said: string[] = [];
    for (const { id } of VISITS) {
      const was = visitStatus(before.phone[id], before.seen[id]).text;
      const is = visitStatus(state.phone[id], state.seen[id]).text;
      if (was !== is) said.push(`${visitInfo(id).customer}: ${is}.`);
      const a = before.server[id];
      const b = state.server[id];
      if (b && b.decision === 'waiting' && a?.arrivedAt !== b.arrivedAt) {
        said.push(`Branch queue: ${visitInfo(id).customer} is waiting.`);
      } else if (a && b && a.cashReceived !== b.cashReceived && b.decision === 'waiting') {
        const marked = b.cashReceived === b.submission.amount;
        said.push(marked ? `Cash marked received for ${visitInfo(id).customer}.` : `Cash mark removed for ${visitInfo(id).customer}.`);
      }
    }
    if (said.length) setMessage(said.join(' '));
  }, [state]);
  return message;
}

export const NETWORKS = [
  { id: 'online', label: 'Online' },
  { id: 'offline', label: 'Offline' },
  { id: 'fail', label: 'Fail once' },
] as const;

export const ASSUMPTIONS = [
  'The branch workflow is guessed. There is no evidence from branch staff.',
  'A receipt needs the server, so none is issued while offline.',
  'Over-payment is blocked. That may be wrong: advances could be allowed.',
  'If a sent-back visit changes the amount or payment mode, the old receipt is cancelled and a new one issued.',
  'Only cash is tracked as handed in. Cheque number and UPI reference are not captured.',
  'A branch decision reaches the officer’s phone only when it has a network.',
  'Verify and Mark cash received can be undone from the message for 8 seconds, last action only. The officer may see Verified before it is undone.',
];

export const FOOTER = 'Concept by Rehan Pinjari. Sample data. Not affiliated with any lender or software company.';
