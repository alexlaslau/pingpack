const METERS_PER_DEGREE = 111320;
const BACKGROUND_RING = 2;
const SMOOTHING = 0.25;
const KIND_NOUNS = { bar: "bar", wc: "WC", altul: "punct" };

export function distanceMeters(from, to) {
  const east = (to.lon - from.lon) * METERS_PER_DEGREE * Math.cos((from.lat * Math.PI) / 180);
  const north = (to.lat - from.lat) * METERS_PER_DEGREE;
  return Math.hypot(east, north);
}

export function estimateQueues(points, positions, samplingFactor, previous = []) {
  return points.map((point) => {
    let inside = 0;
    let ring = 0;
    for (const position of positions) {
      const distance = distanceMeters(point, position);
      if (distance < point.radiusMeters) inside += 1;
      else if (distance < point.radiusMeters * BACKGROUND_RING) ring += 1;
    }
    const passersby = ring / (BACKGROUND_RING ** 2 - 1);
    const measured = Math.max(0, inside - passersby) * samplingFactor;
    const before = previous.find(({ id }) => id === point.id);
    const people = before ? before.people + SMOOTHING * (measured - before.people) : measured;
    return { ...point, people, waitMinutes: people / point.perMinute };
  });
}

export function formatWait(minutes) {
  return minutes < 1 ? "fără coadă" : `~${Math.round(minutes)} min`;
}

export function describeQueues(queues) {
  return Object.entries(KIND_NOUNS)
    .map(([kind, noun]) => {
      const options = queues.filter((queue) => queue.kind === kind);
      if (options.length === 0) return null;
      const best = options.reduce((a, b) => (b.waitMinutes < a.waitMinutes ? b : a));
      const lead = options.length === 1 ? `Singurul ${noun}` : `Cel mai liber ${noun}`;
      return `${lead}: ${best.name}, ${formatWait(best.waitMinutes)}`;
    })
    .filter(Boolean)
    .join("\n");
}
