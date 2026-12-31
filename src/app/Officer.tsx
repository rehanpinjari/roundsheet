/* The officer's phone, built from Lime. Behaviour is in flow/officer.tsx. */
import { useEffect, useRef } from 'react';
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/lime/ui/alert-dialog';
import { Avatar } from '@/components/lime/ui/avatar';
import { Badge } from '@/components/lime/ui/badge';
import { Button } from '@/components/lime/ui/button';
import { Empty, EmptyDescription, EmptyTitle } from '@/components/lime/ui/empty';
import { Field, FieldError, FieldLabel } from '@/components/lime/ui/field';
import { Input } from '@/components/lime/ui/input';
import { Keypad, pressKey } from '@/components/lime/ui/keypad';
import { List, ListIcon, ListItem } from '@/components/lime/ui/list';
import { Progress } from '@/components/lime/ui/progress';
import { Radio, RadioGroup } from '@/components/lime/ui/radio';
import { ArrowLeft, Checkmark, CheckmarkFilled, Close, Icon, Location, Time, Wallet } from '@/components/lime/icon';
import { LimePortalProvider } from '@/lib/lime/portal';
import { useOfficerFlow } from '../flow/officer';
import { useWide } from '../flow/shell';
import { isPaid, MODES, OUTCOMES, outcomeLabel, parseAmount, REASONS, todayIso, type Mode, type Outcome } from '../model';
import type { State } from '../store';
import { BADGE, Choices, Notice, rupees } from './parts';

const OUTCOME_ICON: Record<Outcome, typeof Wallet> = {
  full: CheckmarkFilled, part: Wallet, later: Time, unpaid: Close, absent: Location,
};

export function Officer({ state }: { state: State }) {
  const f = useOfficerFlow(state, rupees);
  // side by side the phone scrolls inside itself; narrow or zoomed, the page scrolls and the main button stays put
  const wide = useWide();
  const { name, form, info, visit, seen } = f;
  const dateField = form?.outcome === 'later' ? 'promisedDate' : 'nextDate';
  const paid = !!form && isPaid(form.outcome);
  // shown once something has been typed, so an empty pad is not already an error
  const problem = paid && form.amount !== '' ? f.amountProblem : undefined;
  // On the keypad screen nothing may add height, or the pad's last row drops off a laptop screen: a notice
  // takes the hint's line, and the one-tap fix for a wrong outcome takes the main button's place.
  const keypadStep = name === 'details' && paid;
  const aside = keypadStep ? f.notices.find((n) => n.key === 'fix') ?? f.notices.find((n) => n.key === 'net') : undefined;

  const recorded = f.cards.filter((c) => c.submitted);
  const toCollect = f.cards.reduce((sum, c) => sum + c.due - (c.submitted?.amount ?? 0), 0);
  const next = f.cards.find((c) => !c.submitted);

  // the result screen already names the customer, outcome and amount above, so its list starts at what is new:
  // the receipt is what the officer shows the customer, and must not sit below the fold
  const shownAbove = ['Customer', 'Outcome', 'Amount'];
  const rows = name !== 'visit' ? f.rows
    : f.rows.filter(([k]) => !shownAbove.includes(k)).sort(([k]) => (k.includes('Receipt') || k.includes('receipt') ? -1 : 1));

  // A real keyboard types the amount from anywhere on this step, not only with focus on a pad key.
  const root = useRef<HTMLElement>(null);
  const typed = useRef(false);
  const onKey = useRef<(e: KeyboardEvent) => void>(() => {});
  onKey.current = (e) => {
    if (name !== 'details' || !paid || f.sheet || e.ctrlKey || e.metaKey || e.altKey) return;
    // nothing to type into while the phone is behind the branch tab
    if (!root.current?.offsetParent) return;
    const target = e.target as HTMLElement;
    if (target.closest('input, textarea, select, [role="dialog"], [role="alertdialog"]')) return;
    if (e.key === 'Tab') {
      typed.current = false;
      return;
    }
    if (e.key === 'Enter') {
      // Enter means "done" after typing; on a control the person tabbed to, it still presses that control
      const control = target.closest('button, a, [role="radio"], [role="tab"]');
      if (!control || (typed.current && control.matches('[data-slot="keypad-key"]'))) {
        e.preventDefault();
        f.check();
      }
      return;
    }
    const key = e.key === 'Backspace' ? 'delete' : e.key === ',' ? '.' : e.key;
    if (!/^(\d|\.|delete)$/.test(key)) return;
    typed.current = true;
    // the pad has already handled it if the focus was on one of its keys
    if (e.defaultPrevented) return;
    e.preventDefault();
    f.padChange(pressKey(form!.amount, key));
  };
  useEffect(() => {
    const listen = (e: KeyboardEvent) => onKey.current(e);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);

  // keep the words on screen while the dialog closes
  const sheet = useRef(f.sheet);
  if (f.sheet) sheet.current = f.sheet;

  // one glowing action per screen, each with its own key so a press never lands on a different button
  const primary = name === 'list' ? (state.officer === 1 && next
      ? <Button key="next" size="lg" className="w-full" onClick={() => f.openVisit(next.id)}>Record next visit</Button>
      : null)
    : name === 'details' && problem?.suggest
      ? <Button key="fix" size="lg" className="w-full" onClick={() => f.useSuggestion(problem.suggest!)}>Change to {outcomeLabel(problem.suggest)}</Button>
    : name === 'details' ? <Button key="check" size="lg" type="submit" form="visit-form" className="w-full" disabled={paid && Boolean(f.amountProblem)}>Check before sending</Button>
    : name === 'review' ? <Button key="submit" size="lg" className="w-full" onClick={f.submit}>Submit visit</Button>
    : name !== 'visit' ? null
    : visit!.status === 'saved' ? <Button key="try" size="lg" className="w-full" onClick={f.tryNow}>Try sending now</Button>
    : visit!.status === 'failed' ? <Button key="retry" size="lg" className="w-full" onClick={f.retry}>Retry sending</Button>
    : visit!.status === 'sent' && seen?.decision === 'sentback' ? <Button key="correct" size="lg" className="w-full" onClick={f.correct}>Correct and resubmit</Button>
    : null;

  return (
    <section ref={root} aria-label="Officer view (phone)" className={`flex flex-1 flex-col rounded-sheet border border-line-strong bg-page ${wide ? 'min-h-0 overflow-hidden' : ''}`}>
      <LimePortalProvider>
        <header className="flex items-center gap-2 px-4 pt-2 pb-1">
          {f.back && (
            <Button variant="ghost" size="icon-lg" aria-label="Back" onClick={f.back}>
              <Icon icon={ArrowLeft} size={20} />
            </Button>
          )}
          <div className="flex min-w-0 flex-1 flex-col">
            <h2 ref={f.heading} tabIndex={-1} className="w-fit max-w-full rounded-sm text-xl leading-tight font-semibold tracking-tight">{f.title}</h2>
            <p className="text-sm text-fg-2">{f.sub}</p>
          </div>
          {name === 'list' && <Avatar name={`Officer ${state.officer}`} size="sm" />}
        </header>

        <div ref={f.body} data-scroll role="group" aria-label="Screen content" tabIndex={name === 'review' || name === 'visit' ? 0 : undefined}
          className={`flex flex-1 flex-col gap-3 px-4 pb-2 *:shrink-0 ${wide ? 'min-h-0 overflow-y-auto' : ''}`}>
          {f.figure && (
            <div className="flex flex-col items-center gap-1 py-1 text-center">
              <p className="text-3xl font-semibold tracking-tight tabular-nums">{f.figure.headline}</p>
              {f.figure.note && <p className="text-sm text-fg-2">{f.figure.note}</p>}
              {name === 'visit' && (
                <Badge variant={BADGE[f.cards.find((c) => c.id === f.id)!.status.tone]}>
                  {visit!.status === 'saved' ? 'Saved' : visit!.status === 'sending' ? 'Sending' : visit!.status === 'failed' ? 'Not sent'
                    : seen?.decision === 'verified' ? 'Verified' : seen?.decision === 'sentback' ? 'Sent back' : 'Waiting'}
                </Badge>
              )}
            </div>
          )}

          {!keypadStep && f.notices.map((n) => <Notice key={n.key} tone={n.tone} role={n.role}>{n.body}</Notice>)}

          {name === 'list' && (state.officer === 2 ? (
            <Empty>
              <EmptyTitle>No visits today</EmptyTitle>
              <EmptyDescription>If you expected some, ask your branch.</EmptyDescription>
            </Empty>
          ) : (
            <>
              <div className="flex flex-col items-center gap-1 text-center">
                <p className="text-sm text-fg-2">Still to collect today</p>
                <p className="text-3xl font-semibold tracking-tight tabular-nums">{rupees(toCollect)}</p>
              </div>
              <div className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-medium">Visits recorded</p>
                  <p className="text-sm text-fg-2 tabular-nums">{recorded.length} of {f.cards.length}</p>
                </div>
                <Progress value={recorded.length} max={f.cards.length} label="Visits recorded" valueText={`${recorded.length} of ${f.cards.length}`} />
              </div>
              <List className="-mx-4">
                {f.cards.map((c) => (
                  <ListItem
                    key={c.id}
                    data-visit={c.id}
                    onClick={() => f.openVisit(c.id)}
                    leading={<Avatar name={c.customer} />}
                    title={c.customer}
                    description={<Badge variant={BADGE[c.status.tone]}>{c.status.text}</Badge>}
                    trailing={!c.submitted ? `${rupees(c.due)} due`
                      : isPaid(c.submitted.outcome) ? rupees(c.submitted.amount!) : outcomeLabel(c.submitted.outcome)}
                  />
                ))}
              </List>
            </>
          ))}

          {name === 'outcome' && (
            <List variant="grouped">
              {OUTCOMES.map((o) => {
                const current = form!.outcome === o.id;
                return (
                  <ListItem
                    key={o.id}
                    chevron
                    onClick={() => f.choose(o.id)}
                    leading={<ListIcon icon={OUTCOME_ICON[o.id]} />}
                    trailing={current ? <Icon icon={Checkmark} size={20} /> : undefined}
                    title={o.label}
                    description={current ? `Selected now${form!.amount ? ` · ${f.typed()} entered` : ''}` : o.hint}
                  />
                );
              })}
            </List>
          )}

          {name === 'details' && (
            <form id="visit-form" noValidate className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); f.check(); }}>
              {paid ? (
                <>
                  <div className="flex flex-col items-center gap-1 text-center">
                    <output aria-live="polite" aria-label="Amount received" className="text-3xl font-semibold tracking-tight tabular-nums">
                      {rupees(parseAmount(form!.amount) ?? 0)}
                    </output>
                    {problem
                      ? <p role="alert" className="text-sm text-danger-text">{problem.message}</p>
                      : aside
                        ? <p className={`text-sm ${aside.tone === 'error' ? 'text-danger-text' : 'text-fg-2'}`}>{aside.key === 'net' ? 'No network. This will stay on this phone.' : aside.body}</p>
                        : <p className="text-sm text-fg-2">{form!.amount === '' ? 'Enter the amount received' : f.dueHint() ?? 'Full amount due'}</p>}
                  </div>
                  <Choices label="How was it paid?" value={form!.mode} options={MODES.map((m) => ({ id: m, label: m }))}
                    onChange={(mode) => f.change({ mode: mode as Mode })} />
                  {/* keys pressed by mouse or finger count as typing, so a following Enter means "done" */}
                  <Keypad className="mx-auto" value={form!.amount} onValueChange={f.padChange} onPointerDown={() => { typed.current = true; }} />
                </>
              ) : (
                <>
                  {form!.outcome === 'unpaid' && (
                    <section className="flex flex-col gap-2">
                      <h3 className="text-lg font-semibold">Reason</h3>
                      <RadioGroup aria-label="Reason" className="gap-0" aria-invalid={f.errorFor('reason') ? true : undefined}
                        value={form!.reason} onValueChange={(reason) => f.change({ reason: reason as string })}>
                        {REASONS.map((r) => (
                          <label key={r} className="flex min-h-12 items-center gap-3 text-base">
                            <Radio value={r} />
                            {r}
                          </label>
                        ))}
                      </RadioGroup>
                      {f.errorFor('reason') && <p role="alert" className="text-sm text-danger-text">{f.errorFor('reason')!.message}</p>}
                    </section>
                  )}
                  <Field key={dateField} name={dateField} invalid={Boolean(f.errorFor(dateField))}>
                    <FieldLabel>{dateField === 'promisedDate' ? 'Promised date' : 'Next visit date'}</FieldLabel>
                    <Input type="date" size="lg" min={todayIso()} value={form![dateField]}
                      onChange={(e) => f.change({ [dateField]: e.target.value })} />
                    {f.errorFor(dateField) && <FieldError match role="alert">{f.errorFor(dateField)!.message}</FieldError>}
                  </Field>
                  <p className="text-sm text-fg-2">No amount field: nothing was collected.</p>
                </>
              )}
            </form>
          )}

          {(name === 'review' || name === 'visit') && info && rows.length > 0 && (
            <List variant="grouped">
              {rows.map(([k, v]) => <ListItem key={k} title={k} trailing={v} />)}
            </List>
          )}

          {name === 'visit' && (
            <List aria-label="Where this visit is">
              {f.trail.map((t) => (
                <ListItem key={t.label} title={t.label} description={t.detail}
                  leading={<ListIcon icon={t.done ? Checkmark : Time} tone={t.done ? 'success' : 'neutral'} />} />
              ))}
            </List>
          )}

          {f.heldReceipt && (
            <Notice tone="info">
              The customer already has receipt {f.heldReceipt.number} for {f.heldReceipt.amount}. If the amount or payment
              mode changes, that receipt is cancelled and a new one is issued.
            </Notice>
          )}
          {f.countCash && <p className="text-sm text-fg-2">Count the cash once more before you submit.</p>}
        </div>

        {(primary || name === 'visit') && (
          <footer className={`flex flex-col gap-2 bg-page px-4 pt-2 pb-3 ${wide ? '' : 'sticky bottom-0 rounded-b-sheet border-t border-line'}`}>
            {primary}
            {name === 'review' && <Button size="lg" variant="ghost" className="w-full" onClick={f.toDetails}>Edit</Button>}
            {name === 'visit' && (
              <Button size="lg" variant={primary ? 'secondary' : 'primary'} className="w-full" onClick={f.toList}>Back to visits</Button>
            )}
          </footer>
        )}

        <AlertDialog open={Boolean(f.sheet)} onOpenChange={(open) => { if (!open) f.keepAmount(); }}>
          <AlertDialogContent>
            <AlertDialogTitle>{sheet.current?.title}</AlertDialogTitle>
            <AlertDialogDescription>{sheet.current?.text}</AlertDialogDescription>
            <div className="flex flex-col gap-2">
              <Button size="lg" onClick={f.keepAndContinue}>{sheet.current?.keep}</Button>
              <Button size="lg" variant="secondary" onClick={f.removeAmount}>{sheet.current?.remove}</Button>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      </LimePortalProvider>
    </section>
  );
}
