/* Small compositions from Lime tokens for what Lime has no component for. */
import type { ReactNode } from 'react';
import { formatAmount } from '@/components/lime/ui/amount';
import { Radio, RadioGroup } from '@/components/lime/ui/radio';
import type { BadgeProps } from '@/components/lime/ui/badge';
import type { Tone } from '../model';

export const rupees = (n: number) => formatAmount(n, { currency: 'INR' });

export const BADGE: Record<Tone, NonNullable<BadgeProps['variant']>> = {
  neutral: 'neutral', info: 'neutral', offline: 'neutral', waiting: 'warn', error: 'danger', success: 'success',
};

const NOTICE = {
  offline: 'bg-surface text-fg',
  info: 'bg-surface text-fg',
  waiting: 'bg-warn-tint text-warn-text',
  error: 'bg-danger-tint text-danger-text',
  success: 'bg-success-tint text-success-text',
};

/** One choice from a short visible list: Lime's radios, each with a 48px label to press. */
export function Choices({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: readonly { id: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <RadioGroup aria-label={label} className="flex-row flex-wrap gap-x-5 gap-y-0" value={value} onValueChange={(v) => onChange(v as string)}>
      {options.map((o) => (
        <label key={o.id} className="flex min-h-12 items-center gap-2 text-base">
          <Radio value={o.id} />
          {o.label}
        </label>
      ))}
    </RadioGroup>
  );
}

/** A message in the flow of the page. Lime has no banner component. */
export function Notice({ tone, role, children }: { tone: keyof typeof NOTICE; role?: 'status' | 'alert'; children: ReactNode }) {
  return <p role={role} className={`rounded-panel p-3 text-sm ${NOTICE[tone]}`}>{children}</p>;
}
