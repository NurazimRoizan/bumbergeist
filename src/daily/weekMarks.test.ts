import { describe, expect, it } from 'vitest';
import { dateKey } from './dates';
import type { LocalDate } from './dates';
import { weekMarks } from './weekMarks';

const d = (year: number, month: number, day: number): LocalDate => ({ year, month, day });
const win = (date: LocalDate, stars: 1 | 2 | 3 = 3) => ({ date: dateKey(date), stars, rounds: 10, length: 3 });

describe('weekMarks', () => {
  const today = d(2026, 10, 14); // a Wednesday

  it('has seven marks, oldest first, the last one is today, with weekday letters', () => {
    const marks = weekMarks({ history: [] }, today);
    expect(marks).toHaveLength(7);
    expect(marks.map((m) => dateKey(m.date))[0]).toBe('2026-10-08');
    expect(marks[6]?.isToday).toBe(true);
    expect(marks.filter((m) => m.isToday)).toHaveLength(1);
    expect(marks.map((m) => m.letter).join('')).toBe('TFSSMTW');
    expect(marks[6]?.dayName).toBe('Wednesday');
  });

  it('a new player has nothing missed: blank days and an open today', () => {
    const marks = weekMarks({ history: [] }, today);
    expect(marks.slice(0, 6).every((m) => m.status === 'blank')).toBe(true);
    expect(marks[6]?.status).toBe('open');
  });

  it('shows wins with stars, misses after the first win, and keeps blank before it', () => {
    const history = [win(d(2026, 10, 10), 2), win(d(2026, 10, 11), 3), win(d(2026, 10, 13), 1)];
    const marks = weekMarks({ history }, today);
    expect(marks.map((m) => m.status)).toEqual(['blank', 'blank', 'won', 'won', 'missed', 'won', 'open']);
    expect(marks.map((m) => m.stars)).toEqual([0, 0, 2, 3, 0, 1, 0]);
  });

  it('marks a won today as won', () => {
    const marks = weekMarks({ history: [win(today, 3)] }, today);
    expect(marks[6]).toMatchObject({ status: 'won', stars: 3, isToday: true });
  });

  it('labels each mark in words, not only by shape (requirement 6.2)', () => {
    const marks = weekMarks({ history: [win(d(2026, 10, 11), 3), win(d(2026, 10, 13), 1)] }, today);
    expect(marks[3]?.label).toBe('Sunday, won, 3 stars');
    expect(marks[4]?.label).toBe('Monday, missed');
    expect(marks[5]?.label).toBe('Tuesday, won, 1 star');
    expect(marks[6]?.label).toBe('Today, Wednesday, not played yet');
    expect(marks[0]?.label).toBe('Thursday, no puzzle yet');
  });

  it('crosses a month and a year', () => {
    const marks = weekMarks({ history: [] }, d(2027, 1, 2));
    expect(marks.map((m) => dateKey(m.date))).toEqual(['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  });
});