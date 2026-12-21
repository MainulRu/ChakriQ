import test from "node:test";
import assert from "node:assert/strict";
import worker, { bearerToken } from "../services/api/src/index.ts";

test("Bearer authorization parser accepts standard headers", () => {
  assert.equal(bearerToken("Bearer abc.def.ghi"), "abc.def.ghi");
  assert.equal(bearerToken("bearer   token-value"), "token-value");
  assert.equal(bearerToken("Basic abc"), null);
  assert.equal(bearerToken(""), null);
});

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

test("CORS allows only the production web and Android WebView origins", async () => {
  for (const origin of [
    "https://mainulru.github.io",
    "https://appassets.androidplatform.net"
  ]) {
    const response = await worker.fetch(new Request(
      "https://api.chakriq.example/questions/check-answer",
      { method: "OPTIONS", headers: { Origin: origin } }
    ), { APP_ENV: "test" });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("access-control-allow-origin"), origin);
  }
  const denied = await worker.fetch(new Request(
    "https://api.chakriq.example/questions/check-answer",
    { method: "OPTIONS", headers: { Origin: "https://untrusted.example" } }
  ), { APP_ENV: "test" });
  assert.equal(denied.status, 403);
});
