import assert from "node:assert/strict";
import { test } from "node:test";
import { checkRateLimit } from "../lib/rate-limit";
import { RATE_LIMIT_MAX_PER_IP } from "../lib/limits";

test("rate limit blocks a burst from one IP", () => {
  const ip = `test-${Date.now()}`;
  for (let i = 0; i < RATE_LIMIT_MAX_PER_IP; i += 1) {
    assert.equal(checkRateLimit(ip).ok, true);
  }
  const blocked = checkRateLimit(ip);
  assert.equal(blocked.ok, false);
  assert.ok(blocked.retryAfterSec > 0);
});
