import { describe, expect, it } from 'vitest';
import {
  addCalendarDays,
  addWorkdays,
  diffCalendarDays,
  dayOfWeek,
  isIsoDate,
  isWeekend,
} from '../../src/engine/dates';
import { usFederalHolidaySet } from '../../src/engine/holidays';

const noHolidays: ReadonlySet<string> = new Set<string>();

describe('dates', () => {
  it('accepts real ISO dates only', () => {
    expect(isIsoDate('2026-03-02')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('2026-3-2')).toBe(false);
    expect(isIsoDate('2026-03-02T00:00:00Z')).toBe(false);
  });

  it('adds calendar days across month, year and leap boundaries', () => {
    expect(addCalendarDays('2026-03-02', 30)).toBe('2026-04-01');
    expect(addCalendarDays('2026-12-20', 30)).toBe('2027-01-19');
    expect(addCalendarDays('2028-02-01', 30)).toBe('2028-03-02');
    expect(addCalendarDays('2026-03-02', 0)).toBe('2026-03-02');
  });

  it('measures remaining calendar days as dueDate - asOf', () => {
    expect(diffCalendarDays('2026-03-02', '2026-04-01')).toBe(30);
    expect(diffCalendarDays('2026-04-01', '2026-03-02')).toBe(-30);
  });

  it('reports the weekday in UTC', () => {
    expect(dayOfWeek('2026-03-02')).toBe(1);
    expect(dayOfWeek('2026-03-06')).toBe(5);
    expect(dayOfWeek('2026-04-05')).toBe(0);
    expect(isWeekend('2026-04-05')).toBe(true);
    expect(isWeekend('2026-03-06')).toBe(false);
  });

  it('counts work days from the day after the basis date', () => {
    expect(addWorkdays('2026-03-02', 5, noHolidays)).toBe('2026-03-09');
    expect(addWorkdays('2026-03-06', 1, noHolidays)).toBe('2026-03-09');
  });

  it('skips weekends and federal holidays', () => {
    const holidays = usFederalHolidaySet(2026, 2026);
    expect(addWorkdays('2026-05-21', 5, holidays)).toBe('2026-05-29');
    expect(addWorkdays('2026-06-17', 5, holidays)).toBe('2026-06-25');
  });

  it('rejects a negative work-day count', () => {
    expect(() => addWorkdays('2026-03-02', -1, noHolidays)).toThrow();
  });
});
