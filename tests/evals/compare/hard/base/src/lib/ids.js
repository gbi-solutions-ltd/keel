export function ids() {
  const counts = {};
  return (prefix) => {
    counts[prefix] = (counts[prefix] ?? 0) + 1;
    return `${prefix}_${String(counts[prefix]).padStart(6, '0')}`;
  };
}
