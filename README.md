# JavaScript Days 46-50

Daily engineering programs by **Mashhood Ali**. One real, tested program per day, industrial patterns, no toy examples.

## Programs

| Day | Program | What it does |
|---|---|---|
| 46 | [Resilient HTTP Client (Retry + Circuit Breaker)](day-46-resilient-client/) | Bounded retries with full-jitter exponential backoff, Retry-After honoured and capped, circuit breaker with half-open probe. Transport injected for testability. |

## Day 46 design notes

Bounded retries with full-jitter exponential backoff, Retry-After honoured and capped, circuit breaker with half-open probe. Transport injected for testability.

**Verified run:**

```text
resilient-client: 5 tests defined
✔ retries 5xx then succeeds (1.51302ms)
✔ does not retry 4xx (0.320872ms)
✔ honours Retry-After capped at maxDelayMs (1.117517ms)
✔ circuit opens after threshold and fails fast (0.854532ms)
✔ half-open probe after cooldown closes circuit on success (0.307601ms)
ℹ tests 5
ℹ suites 0
ℹ pass 5
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 136.30944
```

![Day 46 actual test output](docs/screenshots/day-46-output.svg)

Run it:

```bash
cd day-46-resilient-client
node --test
```

## Day 47: Circuit Breaker with Half-Open Probe

[`day-47-circuit-breaker/`](day-47-circuit-breaker/) - protects a downstream
dependency from cascading failure. Closed, open (reject fast with
`retryAfterMs`, downstream untouched) and half-open states; half-open admits
exactly one probe while concurrent callers are still rejected. Injectable
clock, zero dependencies, `node:test` suite.

![Day 47 actual test output](docs/screenshots/day-47-output.svg)

```bash
cd day-47-circuit-breaker
node --test circuit-breaker.test.mjs
```

## Day 49: Telemetry Downsampler (LTTB)

[`day-49-telemetry-downsampler/`](day-49-telemetry-downsampler/) - the chart
layer of an industry dashboard. A sensor produces 86,400 points a day; naive
every-Nth sampling deletes exactly the pressure spike the engineer opened the
chart to see. Largest-Triangle-Three-Buckets keeps the points that preserve
the visual shape, peaks included, in O(n) time. Sensor outages split the
series into segments instead of drawing a fake straight line across missing
hours, and each segment gets a share of the point budget. Zero dependencies,
`node:test` suite, 6 of 6 passing.

![Day 49 actual test output](docs/screenshots/day-49-output.svg)

```bash
cd day-49-telemetry-downsampler
node --test downsample.test.mjs
```
