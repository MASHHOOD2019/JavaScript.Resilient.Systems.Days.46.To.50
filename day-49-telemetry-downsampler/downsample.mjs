// Largest-Triangle-Three-Buckets (LTTB) downsampling for plant telemetry
// charts. A dashboard cannot draw 86,400 points per sensor per day, and naive
// every-Nth sampling deletes exactly the spikes an engineer opened the chart
// to see. LTTB keeps the points that preserve the visual shape, including
// peaks, in O(n) time and O(threshold) extra space.
//
// Gap handling: sensor outages must render as breaks, not as a straight line
// across missing hours. splitOnGaps() segments the series first; each segment
// is downsampled independently with a share of the point budget proportional
// to its length (minimum 2 points per segment so a short burst still shows).

export function lttb(points, threshold) {
  if (!Array.isArray(points)) throw new TypeError("points must be an array");
  if (!Number.isInteger(threshold) || threshold < 2)
    throw new RangeError("threshold must be an integer >= 2");
  for (const p of points) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y))
      throw new TypeError("every point needs finite x and y");
  }
  const n = points.length;
  if (threshold >= n || n === 0) return points.slice();
  if (threshold === 2) return [points[0], points[n - 1]];

  const sampled = [points[0]];
  const bucketSize = (n - 2) / (threshold - 2);
  let a = 0; // index of last selected point
  for (let i = 0; i < threshold - 2; i++) {
    // Average of the next bucket: the third corner of the triangle.
    const avgStart = Math.floor((i + 1) * bucketSize) + 1;
    const avgEnd = Math.min(Math.floor((i + 2) * bucketSize) + 1, n);
    let avgX = 0, avgY = 0;
    for (let j = avgStart; j < avgEnd; j++) { avgX += points[j].x; avgY += points[j].y; }
    const avgCount = Math.max(avgEnd - avgStart, 1);
    avgX /= avgCount; avgY /= avgCount;

    const rangeStart = Math.floor(i * bucketSize) + 1;
    const rangeEnd = Math.floor((i + 1) * bucketSize) + 1;
    const ax = points[a].x, ay = points[a].y;
    let best = rangeStart, bestArea = -1;
    for (let j = rangeStart; j < rangeEnd; j++) {
      const area = Math.abs((ax - avgX) * (points[j].y - ay) -
                            (ax - points[j].x) * (avgY - ay)) / 2;
      if (area > bestArea) { bestArea = area; best = j; }
    }
    sampled.push(points[best]);
    a = best;
  }
  sampled.push(points[n - 1]);
  return sampled;
}

export function splitOnGaps(points, maxGap) {
  if (!Number.isFinite(maxGap) || maxGap <= 0)
    throw new RangeError("maxGap must be positive");
  const segments = [];
  let current = [];
  for (const p of points) {
    if (current.length && p.x - current[current.length - 1].x > maxGap) {
      segments.push(current); current = [];
    }
    current.push(p);
  }
  if (current.length) segments.push(current);
  return segments;
}

export function downsampleSeries(points, threshold, maxGap) {
  const segments = splitOnGaps(points, maxGap);
  const total = points.length;
  if (total === 0) return [];
  return segments.map((seg) => {
    const share = Math.max(2, Math.round(threshold * seg.length / total));
    return lttb(seg, Math.min(share, seg.length));
  });
}
