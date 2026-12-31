import { useState } from 'react';
import { Button } from '@/components/lime/ui/button';
import { Segmented, SegmentedItem } from '@/components/lime/ui/segmented';
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/lime/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/lime/ui/tabs';
import { ASSUMPTIONS, FOOTER, NETWORKS, useAnnouncements, useWide } from '../flow/shell';
import type { Network, OfficerId } from '../model';
import { dispatch, useStore, type State } from '../store';
import { useDelivery } from '../useDelivery';
import { Branch } from './Branch';
import { Officer } from './Officer';

function DemoControls({ state }: { state: State }) {
  return (
    <div role="group" aria-label="Demo controls" className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-panel border border-dashed border-line-strong px-3 py-2">
      <p className="text-sm font-semibold">Demo controls, not part of the product</p>
      <Segmented aria-label="Officer phone network" value={state.network}
        onValueChange={(network) => dispatch({ type: 'network', network: network as Network })}>
        {NETWORKS.map((n) => <SegmentedItem key={n.id} value={n.id}>{n.label}</SegmentedItem>)}
      </Segmented>
      <Segmented aria-label="Signed in as" value={String(state.officer)}
        onValueChange={(officer) => dispatch({ type: 'officer', officer: Number(officer) as OfficerId })}>
        <SegmentedItem value="1">Officer 1</SegmentedItem>
        <SegmentedItem value="2">Officer 2</SegmentedItem>
      </Segmented>
      <nav aria-label="Other pages" className="ms-auto flex gap-4 text-sm font-medium">
        <a className="flex min-h-12 items-center underline-offset-4 hover:underline" href="before.html">Before</a>
        <a className="flex min-h-12 items-center underline-offset-4 hover:underline" href="components.html">Components</a>
      </nav>
      <Button size="lg" variant="outline" onClick={() => dispatch({ type: 'reset' })}>Reset</Button>
    </div>
  );
}

export function App() {
  const state = useStore();
  const wide = useWide();
  const [tab, setTab] = useState<'officer' | 'branch'>('officer');
  const announcement = useAnnouncements(state);
  useDelivery(state);
  const waiting = Object.values(state.server).filter((r) => r.decision === 'waiting').length;

  // both views stay mounted so switching tabs, or widening the window, never loses where you were
  const panel = (name: 'officer' | 'branch') => ({
    value: name,
    keepMounted: true,
    ...(wide ? { hidden: false, inert: false, role: 'group', tabIndex: -1, 'aria-labelledby': undefined } : {}),
  });
  const shown = (name: 'officer' | 'branch') => (wide || tab === name ? 'flex' : 'hidden');

  return (
    <div className={`flex flex-col gap-2 bg-page p-2 text-fg ${wide ? 'h-dvh min-h-160' : 'min-h-dvh'}`}>
      <h1 className="sr-only">Roundsheet visit record demo</h1>
      <DemoControls state={state} />
      <Tabs className={wide ? 'min-h-0 flex-1' : 'flex-1'} value={tab} onValueChange={(value) => setTab(value as 'officer' | 'branch')}>
        {!wide && (
          <TabsList activateOnFocus aria-label="View">
            <TabsTrigger value="officer">Officer</TabsTrigger>
            <TabsTrigger value="branch">{`Branch (${waiting} waiting)`}</TabsTrigger>
          </TabsList>
        )}
        <main className="flex min-h-0 flex-1 justify-center gap-4">
          <TabsContent {...panel('officer')} className={`${shown('officer')} min-h-0 w-full max-w-98 flex-col`}>
            <Officer key={`${state.epoch}-${state.officer}`} state={state} />
          </TabsContent>
          <TabsContent {...panel('branch')} className={`${shown('branch')} relative min-h-0 max-w-5xl min-w-0 flex-1 flex-col`}>
            <Branch key={state.epoch} state={state} active={tab === 'branch'} />
          </TabsContent>
        </main>
      </Tabs>
      <footer className="flex flex-wrap items-center justify-center gap-x-4">
        {/* a side panel, so opening it never squeezes the two views */}
        <Sheet>
          <SheetTrigger render={<Button size="lg" variant="ghost" />}>Assumptions</SheetTrigger>
          <SheetContent>
            <SheetHeader>
              <SheetTitle>Assumptions</SheetTitle>
            </SheetHeader>
            <SheetBody>
              <ul className="flex list-disc flex-col gap-2 ps-5 text-sm">{ASSUMPTIONS.map((a) => <li key={a}>{a}</li>)}</ul>
            </SheetBody>
          </SheetContent>
        </Sheet>
        <p className="text-center text-sm text-fg-2">{FOOTER}</p>
      </footer>
      <div className="sr-only" role="status" aria-live="polite" data-live>{announcement}</div>
    </div>
  );
}
