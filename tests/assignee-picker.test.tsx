import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AssigneePicker, splitLine } from '@/components/calls/assignee-picker';

const team = [
  { id: 'g', name: 'Gabriel Ortiz', email: null },
  { id: 'l', name: 'Liam', email: null },
  { id: 'n', name: 'Nadav K', email: null },
];

describe('AssigneePicker', () => {
  it('lists every active teammate, not just Liam and Nadav', () => {
    const html = renderToStaticMarkup(<AssigneePicker assignees={team} selected={['g']} onChange={() => {}} legend="Who" />);
    for (const n of ['Gabriel', 'Liam', 'Nadav']) expect(html).toContain(n);
    expect(html.match(/checked=""/g)).toHaveLength(1);
  });

  it('describes the split', () => {
    expect(splitLine(team, ['g', 'n'], 100)).toBe('100 each for Gabriel and Nadav — no company goes to two people.');
    expect(splitLine(team, ['g'], 50)).toBe('50 new prospects for Gabriel.');
    expect(splitLine(team, ['g', 'l', 'n'], 10)).toBe('10 each for Gabriel, Liam and Nadav — no company goes to two people.');
    expect(splitLine(team, [], 10)).toBe('Pick at least one person.');
  });
});
