import test from "node:test";
import assert from "node:assert/strict";
import { universalRetryDelayMs } from "../services/api/src/universal-sync-retry.ts";

test("Universal sync retries use capped exponential backoff", () => {
  assert.equal(universalRetryDelayMs(1), 15 * 60 * 1000);
  assert.equal(universalRetryDelayMs(2), 30 * 60 * 1000);
  assert.equal(universalRetryDelayMs(3), 60 * 60 * 1000);
  assert.equal(universalRetryDelayMs(5), 4 * 60 * 60 * 1000);
  assert.equal(universalRetryDelayMs(6), 6 * 60 * 60 * 1000);
  assert.equal(universalRetryDelayMs(20), 6 * 60 * 60 * 1000);
});

test("Universal sync retry delay normalizes invalid attempts", () => {
  assert.equal(universalRetryDelayMs(0), 15 * 60 * 1000);
  assert.equal(universalRetryDelayMs(-3), 15 * 60 * 1000);
  assert.equal(universalRetryDelayMs(2.9), 30 * 60 * 1000);
});
