export function formatPattern(sizes: number[]) {
  return sizes.join("+");
}

export function resolvePatternsForDemand(
  patterns: number[][],
  demand: number,
): number[][] {
  if (demand <= 0) return [];
  const resolved: number[][] = [];
  const seen = new Set<string>();
  for (const pattern of patterns) {
    if (!pattern || pattern.length === 0) continue;
    const sizes: number[] = [];
    let remaining = demand;
    for (const sessionSize of pattern) {
      if (remaining <= 0) break;
      const size = Math.min(sessionSize, remaining);
      if (size <= 0) continue;
      sizes.push(size);
      remaining -= size;
    }
    if (remaining > 0) sizes.push(remaining);
    const key = sizes.join(",");
    if (!seen.has(key)) {
      seen.add(key);
      resolved.push(sizes);
    }
  }
  return resolved;
}

export function largestPatternSize(pattern: number[]) {
  return pattern.reduce((max, size) => Math.max(max, size), 0);
}

export function maxRunPerDay(days: { periods: number[] }[]) {
  return days.map((day) => {
    const sorted = [...new Set(day.periods)].sort((a, b) => a - b);
    let best = 0;
    let current = 0;
    let previous: number | null = null;
    for (const period of sorted) {
      current = previous !== null && period === previous + 1 ? current + 1 : 1;
      if (current > best) best = current;
      previous = period;
    }
    return best;
  });
}

export function maxRunInDays(days: { periods: number[] }[]) {
  return Math.max(0, ...maxRunPerDay(days));
}

export function patternFitsDistinctDays(
  pattern: number[],
  dayRuns: number[],
) {
  const capacities = dayRuns
    .filter((capacity) => capacity > 0)
    .sort((a, b) => b - a);
  const sizes = [...pattern].sort((a, b) => b - a);
  if (sizes.length > capacities.length) return false;
  return sizes.every((size, index) => capacities[index] >= size);
}
