// Author: Mashhood Ali
// Resilient HTTP client core: bounded retries with full-jitter exponential
// backoff, Retry-After honoured, and a circuit breaker so a dead dependency
// fails fast instead of queueing timeouts behind it. Transport is injected,
// which keeps the policy unit-testable without a network.
export class CircuitOpenError extends Error {}
export class ResilientClient {
  constructor({ transport, maxRetries = 3, baseDelayMs = 100, maxDelayMs = 5000,
                failureThreshold = 5, cooldownMs = 30000,
                sleep = ms => new Promise(r => setTimeout(r, ms)),
                random = Math.random, now = Date.now } = {}) {
    if (typeof transport !== 'function') throw new TypeError('transport required');
    Object.assign(this, { transport, maxRetries, baseDelayMs, maxDelayMs,
      failureThreshold, cooldownMs, sleep, random, now });
    this.consecutiveFailures = 0;
    this.openedAt = null;
  }
  get circuitOpen() {
    return this.openedAt !== null && this.now() - this.openedAt < this.cooldownMs;
  }
  async request(req) {
    if (this.circuitOpen) throw new CircuitOpenError('circuit open, failing fast');
    if (this.openedAt !== null) this.openedAt = null; // half-open probe
    let lastError;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const res = await this.transport(req);
        if (res.status < 500 && res.status !== 429) { this.#onSuccess(); return res; }
        lastError = new Error(`upstream ${res.status}`);
        if (attempt === this.maxRetries) break;
        await this.sleep(this.#delay(attempt, res.headers?.['retry-after']));
      } catch (err) {
        lastError = err;
        if (attempt === this.maxRetries) break;
        await this.sleep(this.#delay(attempt));
      }
    }
    this.#onFailure();
    throw lastError;
  }
  #delay(attempt, retryAfter) {
    const secs = Number(retryAfter);
    if (Number.isFinite(secs) && secs >= 0) return Math.min(secs * 1000, this.maxDelayMs);
    const ceiling = Math.min(this.maxDelayMs, this.baseDelayMs * 2 ** attempt);
    return Math.floor(this.random() * ceiling); // full jitter avoids retry storms
  }
  #onSuccess() { this.consecutiveFailures = 0; this.openedAt = null; }
  #onFailure() {
    if (++this.consecutiveFailures >= this.failureThreshold) this.openedAt = this.now();
  }
}
