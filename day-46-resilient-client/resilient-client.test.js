// Author: Mashhood Ali
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ResilientClient, CircuitOpenError } from './resilient-client.js';
const noSleep = async () => {};
test('retries 5xx then succeeds', async () => {
  let calls = 0;
  const c = new ResilientClient({ sleep: noSleep, random: () => 0,
    transport: async () => (++calls < 3 ? { status: 503 } : { status: 200 }) });
  assert.equal((await c.request({})).status, 200);
  assert.equal(calls, 3);
});
test('does not retry 4xx', async () => {
  let calls = 0;
  const c = new ResilientClient({ sleep: noSleep,
    transport: async () => { calls++; return { status: 404 }; } });
  assert.equal((await c.request({})).status, 404);
  assert.equal(calls, 1);
});
test('honours Retry-After capped at maxDelayMs', async () => {
  const delays = [];
  let calls = 0;
  const c = new ResilientClient({ maxDelayMs: 2000, sleep: async ms => delays.push(ms),
    transport: async () => (++calls < 2
      ? { status: 429, headers: { 'retry-after': '60' } } : { status: 200 }) });
  await c.request({});
  assert.deepEqual(delays, [2000]);
});
test('circuit opens after threshold and fails fast', async () => {
  let calls = 0;
  const c = new ResilientClient({ sleep: noSleep, maxRetries: 0, failureThreshold: 2,
    transport: async () => { calls++; return { status: 500 }; } });
  await assert.rejects(c.request({}));
  await assert.rejects(c.request({}));
  await assert.rejects(c.request({}), CircuitOpenError);
  assert.equal(calls, 2); // third request never hit the transport
});
test('half-open probe after cooldown closes circuit on success', async () => {
  let t = 0, healthy = false;
  const c = new ResilientClient({ sleep: noSleep, maxRetries: 0, failureThreshold: 1,
    cooldownMs: 1000, now: () => t,
    transport: async () => ({ status: healthy ? 200 : 500 }) });
  await assert.rejects(c.request({}));
  t = 1001; healthy = true;
  assert.equal((await c.request({})).status, 200);
  assert.equal(c.circuitOpen, false);
});
console.log('resilient-client: 5 tests defined');
