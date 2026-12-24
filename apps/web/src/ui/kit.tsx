import type { ComponentProps, ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { TabsList, TabsTrigger, Tabs as TabsRoot } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import type { AgentStatus } from '../domain/types';
import { statusText } from './text';

/** Side by side: they share the width on a phone and keep their own size on a computer. */
export const Actions = ({ className, ...rest }: ComponentProps<'div'>) => <div className={cn('mt-3 flex flex-wrap items-center gap-2 max-lg:*:[a]:flex-auto max-lg:*:[button]:flex-auto', className)} {...rest} />;

interface Choices<Id extends string> { label: string; options: readonly (readonly [Id, ReactNode])[]; value: Id; onChange: (id: Id) => void }

/** Two or three choices of which one is always on. */
export function Segmented<Id extends string>({ label, options, value, onChange }: Choices<Id>) {
  return (
    <ToggleGroup type="single" variant="outline" size="sm" aria-label={label} value={value} onValueChange={(id) => { if (id) onChange(id as Id); }}>
      {options.map(([id, text]) => <ToggleGroupItem key={id} value={id} className="px-2.5">{text}</ToggleGroupItem>)}
    </ToggleGroup>
  );
}

/** Tabs over a part of a panel; `children` is what the chosen tab shows. */
export function Tabbed<Id extends string>({ label, options, value, onChange, children }: Choices<Id> & { children: ReactNode }) {
  return (
    <TabsRoot value={value} onValueChange={(id) => onChange(id as Id)} className="gap-3">
      <TabsList aria-label={label} className="w-full">{options.map(([id, text]) => <TabsTrigger key={id} value={id}>{text}</TabsTrigger>)}</TabsList>
      {children}
    </TabsRoot>
  );
}

/** A part of the side panel; a line separates it from the one above. */
export const Panel = ({ className, ...rest }: ComponentProps<'section'>) => <section className={cn('p-3.5 sm:p-4 [&+section]:border-t', className)} {...rest} />;
export const Title = ({ className, ...rest }: ComponentProps<'h2'>) => <h2 className={cn('text-lg leading-tight font-bold tracking-tight text-balance', className)} {...rest} />;
export const Hint = ({ className, ...rest }: ComponentProps<'p'>) => <p className={cn('mt-1.5 text-[13px] text-muted-foreground', className)} {...rest} />;
export const Notice = ({ error, className, ...rest }: ComponentProps<'p'> & { error?: boolean }) => <p className={cn('mt-2.5 text-[13px]', error ? 'text-primary' : 'text-pass', className)} {...rest} />;
export const Empty = ({ children }: { children: ReactNode }) => <p className="px-1 py-2 text-sm text-muted-foreground">{children}</p>;

/** One of several choices, with the round button in front. */
export const optionClass = 'flex cursor-pointer gap-2.5 rounded-lg border px-3 py-2 text-sm leading-snug text-muted-foreground has-data-[state=checked]:border-primary has-data-[state=checked]:ring-1 has-data-[state=checked]:ring-primary [&_button]:mt-0.5 [&_strong]:block [&_strong]:font-semibold [&_strong]:text-foreground';
export const scrollBox = 'overflow-auto rounded-lg bg-muted p-3 font-sans text-sm wrap-anywhere whitespace-pre-wrap';

export function Status({ status, className }: { status: AgentStatus; className?: string }) {
  return (
    <Badge variant="ghost" className={cn('rounded-md font-semibold', status === 'working' ? 'bg-work-bg text-work' : ['error', 'limit', 'waiting'].includes(status) ? 'bg-muted text-primary' : 'text-muted-foreground', className)}>{statusText(status)}</Badge>
  );
}
