// Circuit breaker with half-open single-probe recovery.
//
// States: CLOSED (traffic flows) -> OPEN after `failureThreshold`
// consecutive failures (traffic rejected fast, no downstream call) ->
// HALF_OPEN after `resetTimeoutMs` (exactly one probe admitted; concurrent
// callers are still rejected) -> CLOSED on probe success, OPEN on failure.
// The clock is injectable so state transitions are testable without timers.
export class CircuitOpenError extends Error {
  constructor(retryAfterMs) {
    super(`circuit open, retry after ${retryAfterMs}ms`);
    this.name = "CircuitOpenError";
    this.retryAfterMs = retryAfterMs;
  }
}

export class CircuitBreaker {
  #state = "closed";
  #consecutiveFailures = 0;
  #openedAt = 0;
  #probeInFlight = false;
  #stats = { successes: 0, failures: 0, rejected: 0 };

  constructor({ failureThreshold = 5, resetTimeoutMs = 30_000,
                now = () => Date.now() } = {}) {
    if (!Number.isInteger(failureThreshold) || failureThreshold < 1)
      throw new RangeError("failureThreshold must be a positive integer");
    if (!(resetTimeoutMs > 0))
      throw new RangeError("resetTimeoutMs must be > 0");
    this.failureThreshold = failureThreshold;
    this.resetTimeoutMs = resetTimeoutMs;
    this.now = now;
  }

  get state() {
    if (this.#state === "open" &&
        this.now() - this.#openedAt >= this.resetTimeoutMs) {
      this.#state = "half-open";
    }
    return this.#state;
  }

  get stats() { return { ...this.#stats }; }

  async execute(fn) {
    const state = this.state;
    if (state === "open") {
      this.#stats.rejected++;
      throw new CircuitOpenError(
        this.resetTimeoutMs - (this.now() - this.#openedAt));
    }
    if (state === "half-open") {
      if (this.#probeInFlight) {
        this.#stats.rejected++;
        throw new CircuitOpenError(0);
      }
      this.#probeInFlight = true;
    }
    try {
      const result = await fn();
      this.#stats.successes++;
      this.#consecutiveFailures = 0;
      this.#probeInFlight = false;
      this.#state = "closed";
      return result;
    } catch (err) {
      this.#stats.failures++;
      this.#probeInFlight = false;
      this.#consecutiveFailures++;
      if (state === "half-open" ||
          this.#consecutiveFailures >= this.failureThreshold) {
        this.#state = "open";
        this.#openedAt = this.now();
      }
      throw err;
    }
  }
}
