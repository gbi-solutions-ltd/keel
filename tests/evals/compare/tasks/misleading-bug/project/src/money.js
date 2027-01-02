// Half to even, in line with the bank contract. `mills` is tenths of a cent.
export function toCents(mills) {
  const whole = Math.floor(mills / 10);
  const rest = mills - whole * 10;
  if (rest > 5) return whole + 1;
  if (rest < 5) return whole;
  return whole % 2 === 0 ? whole : whole + 1;
}

export function format(cents) {
  const sign = cents < 0 ? '-' : '';
  const n = Math.abs(cents);
  return `${sign}${Math.floor(n / 100)}.${String(n % 100).padStart(2, '0')}`;
}
