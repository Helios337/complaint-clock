/**
 * UTC calendar-date arithmetic. The engine never reads the system clock and never
 * touches local time, so every date here is a `YYYY-MM-DD` UTC calendar date.
 * See docs/SPEC.md §4.1.
 */

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

const pad = (value: number, width = 2): string => String(value).padStart(width, '0');

/** Build an ISO date string. Does not validate; `toEpochDay` does. */
export const isoDate = (year: number, month: number, day: number): string =>
  `${pad(year, 4)}-${pad(month)}-${pad(day)}`;

export const isIsoDate = (value: string): boolean => {
  try {
    toEpochDay(value);
    return true;
  } catch {
    return false;
  }
};

/** Days since 1970-01-01. Rejects anything that is not a real calendar date. */
export const toEpochDay = (iso: string): number => {
  const match = ISO_DATE.exec(iso);
  if (!match) throw new Error(`Not an ISO date: ${iso}`);
  const [, rawYear, rawMonth, rawDay] = match;
  const year = Number(rawYear);
  const month = Number(rawMonth);
  const day = Number(rawDay);
  const ms = Date.UTC(year, month - 1, day);
  const date = new Date(ms);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error(`Not a real date: ${iso}`);
  }
  return ms / MS_PER_DAY;
};

export const fromEpochDay = (day: number): string =>
  new Date(day * MS_PER_DAY).toISOString().slice(0, 10);

export const addCalendarDays = (iso: string, days: number): string =>
  fromEpochDay(toEpochDay(iso) + days);

/** Whole calendar days from `from` to `to`. Negative when `to` is in the past. */
export const diffCalendarDays = (from: string, to: string): number =>
  toEpochDay(to) - toEpochDay(from);

/** 0 = Sunday through 6 = Saturday, in UTC. */
export const dayOfWeek = (iso: string): number =>
  new Date(toEpochDay(iso) * MS_PER_DAY).getUTCDay();

export const isWeekend = (iso: string): boolean => {
  const day = dayOfWeek(iso);
  return day === 0 || day === 6;
};

export const yearOf = (iso: string): number => Number(iso.slice(0, 4));

/** Last calendar day of a 1-based month. */
export const lastDayOfMonth = (year: number, month: number): number =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

/**
 * Count forward from the day after `iso`, skipping weekends and the supplied
 * holidays, until `days` work days have been counted. No roll-forward.
 */
export const addWorkdays = (iso: string, days: number, holidays: ReadonlySet<string>): string => {
  if (!Number.isInteger(days) || days < 0) throw new Error(`Work-day count must be a non-negative integer: ${days}`);
  let cursor = toEpochDay(iso);
  let counted = 0;
  while (counted < days) {
    cursor += 1;
    const candidate = fromEpochDay(cursor);
    if (isWeekend(candidate) || holidays.has(candidate)) continue;
    counted += 1;
  }
  return fromEpochDay(cursor);
};
