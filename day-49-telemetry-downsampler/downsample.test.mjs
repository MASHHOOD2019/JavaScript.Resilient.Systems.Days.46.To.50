import { test } from "node:test";
import assert from "node:assert/strict";
import { lttb, splitOnGaps, downsampleSeries } from "./downsample.mjs";

const series = (n, fn = (i) => Math.sin(i / 50)) =>
  Array.from({ length: n }, (_, i) => ({ x: i, y: fn(i) }));

test("returns exactly threshold points, keeping first and last", () => {
  const out = lttb(series(10000), 200);
  assert.equal(out.length, 200);
  assert.equal(out[0].x, 0);
  assert.equal(out[out.length - 1].x, 9999);
});

test("preserves a narrow spike that every-Nth sampling would delete", () => {
  const pts = series(5000, () => 10);
  pts[2718] = { x: 2718, y: 95 }; // one-sample pressure spike
  const out = lttb(pts, 100);
  assert.ok(out.some((p) => p.y === 95), "spike must survive downsampling");
});

test("x stays strictly increasing", () => {
  const out = lttb(series(3000, (i) => (i * 7919) % 100), 150);
  for (let i = 1; i < out.length; i++) assert.ok(out[i].x > out[i - 1].x);
});

test("small inputs pass through untouched", () => {
  assert.deepEqual(lttb(series(5), 10).length, 5);
  assert.deepEqual(lttb([], 10), []);
  assert.deepEqual(lttb(series(100), 2).map((p) => p.x), [0, 99]);
});

test("gaps split the series instead of bridging an outage", () => {
  const pts = [...series(100), ...series(100).map((p) => ({ x: p.x + 10000, y: p.y }))];
  const segments = splitOnGaps(pts, 60);
  assert.equal(segments.length, 2);
  const drawn = downsampleSeries(pts, 40, 60);
  assert.equal(drawn.length, 2);
  assert.ok(drawn[0].every((p) => p.x < 100));
  assert.ok(drawn[1].every((p) => p.x >= 10000));
});

test("validation rejects bad input", () => {
  assert.throws(() => lttb("nope", 10), TypeError);
  assert.throws(() => lttb(series(10), 1), RangeError);
  assert.throws(() => lttb([{ x: 0, y: NaN }], 2), TypeError);
  assert.throws(() => splitOnGaps(series(3), 0), RangeError);
});
