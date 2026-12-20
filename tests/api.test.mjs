import test from "node:test";
import assert from "node:assert/strict";
import worker from "../services/api/src/index.ts";

test("health endpoint reports the ChakriQ service", async () => {
  const response = await worker.fetch(
    new Request("https://api.chakriq.example/health"),
    { APP_ENV: "test" }
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    success: true,
    service: "chakriq-auth-otp",
    environment: "test",
    status: "running",
    passwordReset: "email-otp"
  });
});

test("unknown routes return a JSON 404", async () => {
  const response = await worker.fetch(
    new Request("https://api.chakriq.example/not-found"),
    { APP_ENV: "test" }
  );
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), {
    success: false,
    error: "NOT_FOUND"
  });
});
