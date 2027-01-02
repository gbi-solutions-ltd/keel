export const addDays = (iso, n) => new Date(Date.parse(iso) + n * 24 * 60 * 60 * 1000).toISOString();
