import test from "node:test";
import assert from "node:assert/strict";
import { canManuallyRetryGitHubSync, safeSyncError } from "../services/api/src/sync-monitor.ts";

test("sync monitor redacts raw upstream details and credentials", () => {
  assert.equal(
    safeSyncError("GitHub contents write HTTP 403: token=ghp_secret-value"),
    "Authentication or permission error; check the service configuration."
  );
  assert.equal(
    safeSyncError("RESOURCE_EXHAUSTED: quota exceeded"),
    "Quota or rate limit reached; retry after the limit resets."
  );
  assert.equal(
    safeSyncError("Question source reference not found in canonical GitHub JSON"),
    "Sync conflict; the source reference needs review before retrying."
  );
  assert.equal(
    safeSyncError("unclassified error with private_key=secret"),
    "Sync failed; detailed diagnostics remain in server logs."
  );
});

test("GitHub conflict items require source repair and cannot be bulk retried", () => {
  assert.equal(canManuallyRetryGitHubSync("retry"), true);
  assert.equal(canManuallyRetryGitHubSync("failed"), true);
  assert.equal(canManuallyRetryGitHubSync("conflict"), false);
  assert.equal(canManuallyRetryGitHubSync("synced"), false);
  assert.equal(canManuallyRetryGitHubSync("pending"), false);
});
