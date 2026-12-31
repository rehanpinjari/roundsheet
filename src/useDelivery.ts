import { useEffect } from 'react';
import { VISITS } from './model';
import { dispatch, SEND_MS, type State } from './store';

/** Finishes any send that is due. Safe in two tabs at once: a repeat delivery is ignored. */
export function useDelivery(state: State) {
  useEffect(() => {
    const timers = VISITS.flatMap(({ id }) => {
      const v = state.phone[id];
      if (v.status !== 'sending') return [];
      const wait = Math.max(0, v.sendingSince! + SEND_MS - Date.now());
      return [window.setTimeout(() => dispatch({ type: 'deliver', id, attempt: v.attempt }), wait)];
    });
    return () => timers.forEach(clearTimeout);
  }, [state]);
}
