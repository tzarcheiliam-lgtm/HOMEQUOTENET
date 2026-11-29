'use client';

import type { CallerOption } from '@/lib/calls/callers';

/** Max people one Find / Import run can be split between (matches the API routes). */
export const MAX_ASSIGNEES_PER_RUN = 10;

/**
 * Who gets the prospects: every active caller, setter and admin as a toggle,
 * so a new teammate (e.g. Gabriel) can be picked the day their account exists.
 */
export function AssigneePicker({
  assignees,
  selected,
  onChange,
  legend,
}: {
  assignees: CallerOption[];
  selected: string[];
  onChange: (ids: string[]) => void;
  legend: string;
}) {
  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id].slice(0, MAX_ASSIGNEES_PER_RUN));
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-sm font-medium">{legend}</legend>
      {assignees.length === 0 ? (
        <p className="text-sm text-muted-foreground">No active callers or setters. Add them under Team first.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {assignees.map((a) => {
            const on = selected.includes(a.id);
            return (
              <label
                key={a.id}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm ${
                  on ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-accent'
                }`}
              >
                <input type="checkbox" checked={on} onChange={() => toggle(a.id)} className="sr-only" />
                {a.name.split(/\s+/)[0]}
              </label>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}

/** "100 each for Gabriel and Nadav — no company goes to two people." */
export function splitLine(assignees: CallerOption[], selected: string[], perCaller: number): string {
  const names = assignees.filter((a) => selected.includes(a.id)).map((a) => a.name.split(/\s+/)[0]);
  if (names.length === 0) return 'Pick at least one person.';
  if (names.length === 1) return `${perCaller} new prospects for ${names[0]}.`;
  const list = names.length === 2 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return `${perCaller} each for ${list} — no company goes to two people.`;
}
