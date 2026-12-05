import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { crossOriginResponse, isSameOrigin } from "../src/lib/same-origin.ts";

const saved = { ...process.env };

beforeEach(() => {
  delete process.env.NEXT_REDIRECT_BASE;
});

afterEach(() => {
  process.env = { ...saved };
});

const request = (headers: Record<string, string>) => new Request("http://localhost/", { method: "POST", headers });

test("allows clients that send no origin", () => {
  assert.equal(isSameOrigin(request({})), true);
});

test("allows the host it was reached on, directly or through a proxy", () => {
  assert.equal(isSameOrigin(request({ origin: "http://tv.test:3000", host: "tv.test:3000" })), true);
  assert.equal(isSameOrigin(request({ origin: "https://tv.test", "x-forwarded-host": "tv.test" })), true);
});

test("allows the configured public address", () => {
  process.env.NEXT_REDIRECT_BASE = "https://public.test";
  assert.equal(isSameOrigin(request({ origin: "https://public.test", host: "internal:3000" })), true);
});

test("refuses other, opaque and malformed origins", () => {
  process.env.NEXT_REDIRECT_BASE = "not a url";
  for (const origin of ["https://evil.test", "http://tv.test:4000", "null", "garbage"]) {
    assert.equal(isSameOrigin(request({ origin, host: "tv.test:3000" })), false, origin);
  }
});

test("the refusal is a 403", async () => {
  const res = crossOriginResponse();
  assert.equal(res.status, 403);
  assert.deepEqual(await res.json(), { error: "cross-origin request refused" });
});
