const DAY = 24 * 60 * 60 * 1000;
const lastDay = (year, month) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

// The anchor is the day of the month a subscription renews on, where the month has it.
export function addMonths(iso, months, anchor) {
  const d = new Date(iso);
  const month = d.getUTCMonth() + months;
  const first = new Date(Date.UTC(d.getUTCFullYear(), month, 1));
  const day = Math.min(anchor, lastDay(first.getUTCFullYear(), first.getUTCMonth()));
  first.setUTCDate(day);
  return first.toISOString();
}

export const midnight = (iso) => `${iso.slice(0, 10)}T00:00:00.000Z`;
export const months = (interval) => (interval === 'year' ? 12 : 1);
export const days = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

export function partOf(amount, now, from, to) {
  return Math.round((amount * days(midnight(now), to)) / days(from, to));
}
