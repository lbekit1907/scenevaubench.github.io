export function rankScope(rows, metric, direction, names) {
  const factor = direction === 'asc' ? 1 : -1;
  const sorted = [...rows].sort((a, b) => {
    const x = a.metrics[metric], y = b.metrics[metric];
    if (x == null) return y == null ? names[a.method_id].localeCompare(names[b.method_id]) : 1;
    if (y == null) return -1;
    return (x - y) * factor || names[a.method_id].localeCompare(names[b.method_id]);
  });
  const ranks = new Map();
  let previous = null, rank = 0;
  sorted.forEach((row, index) => {
    const value = row.metrics[metric];
    if (value == null) ranks.set(row.method_id, null);
    else {
      if (value !== previous) rank = index + 1;
      ranks.set(row.method_id, rank);
      previous = value;
    }
  });
  return { sorted, ranks };
}
