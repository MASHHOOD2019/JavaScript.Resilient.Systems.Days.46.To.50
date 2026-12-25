import assert from "node:assert/strict";
import test from "node:test";
import { CircuitBreaker, CircuitOpenError } from "./circuit-breaker.mjs";

const fail = async () => { throw new Error("downstream down"); };

test("opens after threshold and rejects fast without calling downstream", async () => {
  let now = 0, calls = 0;
  const cb = new CircuitBreaker({ failureThreshold: 3, resetTimeoutMs: 1000, now: () => now });
  for (let i = 0; i < 3; i++)
    await assert.rejects(cb.execute(async () => { calls++; return fail(); }));
  assert.equal(cb.state, "open");
  await assert.rejects(cb.execute(async () => { calls++; }),
    (e) => e instanceof CircuitOpenError && e.retryAfterMs === 1000);
  assert.equal(calls, 3, "downstream must not be called while open");
});

test("half-open admits one probe; success closes, failure re-opens", async () => {
  let now = 0;
  const cb = new CircuitBreaker({ failureThreshold: 1, resetTimeoutMs: 500, now: () => now });
  await assert.rejects(cb.execute(fail));
  now = 500;
  assert.equal(cb.state, "half-open");
  await assert.rejects(cb.execute(fail));       // probe fails
  assert.equal(cb.state, "open");
  now = 1000;
  assert.equal(await cb.execute(async () => "ok"), "ok");
  assert.equal(cb.state, "closed");
  assert.deepEqual(cb.stats, { successes: 1, failures: 2, rejected: 0 });
});

test("success resets the consecutive-failure count", async () => {
  const cb = new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 100 });
  await assert.rejects(cb.execute(fail));
  await cb.execute(async () => 1);
  await assert.rejects(cb.execute(fail));
  assert.equal(cb.state, "closed");
});

test("concurrent callers are rejected while the probe is in flight", async () => {
  let now = 0, release;
  const cb = new CircuitBreaker({ failureThreshold: 1, resetTimeoutMs: 10, now: () => now });
  await assert.rejects(cb.execute(fail));
  now = 10;
  const probe = cb.execute(() => new Promise((r) => { release = r; }));
  await assert.rejects(cb.execute(async () => 1), CircuitOpenError);
  release("recovered");
  assert.equal(await probe, "recovered");
});

test("invalid configuration is rejected", () => {
  assert.throws(() => new CircuitBreaker({ failureThreshold: 0 }), RangeError);
  assert.throws(() => new CircuitBreaker({ resetTimeoutMs: 0 }), RangeError);
});
