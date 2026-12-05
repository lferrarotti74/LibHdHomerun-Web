import assert from "node:assert/strict";
import { afterEach, beforeEach, test, type TestContext } from "node:test";
import { apiFetch, proxy } from "../src/lib/api.ts";

const saved = { ...process.env };

beforeEach(() => {
  delete process.env.API_BASE_URL;
  delete process.env.API_SERVICE_KEY;
});

afterEach(() => {
  process.env = { ...saved };
});

// Replaces fetch and records what would have been sent
function fakeFetch(t: TestContext, reply: () => Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  t.mock.method(globalThis, "fetch", async (url: URL, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return reply();
  });
  return calls;
}

const key = (init: RequestInit) => new Headers(init.headers).get("X-API-Key");

test("uses the internal address and no key by default", async (t) => {
  const calls = fakeFetch(t, () => new Response("{}"));
  await apiFetch("/devices");
  assert.equal(calls[0].url, "http://hdhomerun-api:8000/devices");
  assert.equal(calls[0].init.cache, "no-store");
  assert.equal(key(calls[0].init), null);
});

test("adds the API key and encodes parameters", async (t) => {
  process.env.API_BASE_URL = "http://api.test:9000//";
  process.env.API_SERVICE_KEY = "secret";
  const calls = fakeFetch(t, () => new Response("{}"));
  await apiFetch("/sys/model", { device: "a&b=c" }, { method: "POST" });
  assert.equal(calls[0].url, "http://api.test:9000/sys/model?device=a%26b%3Dc");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(key(calls[0].init), "secret");
});

test("proxy returns the API response unchanged", async (t) => {
  fakeFetch(t, () => new Response("nope", { status: 401, headers: { "content-type": "text/plain" } }));
  const res = await proxy("/devices");
  assert.equal(res.status, 401);
  assert.equal(res.headers.get("content-type"), "text/plain");
  assert.equal(await res.text(), "nope");
});

test("proxy hides the details of a failed request", async (t) => {
  fakeFetch(t, () => {
    throw new Error("connect ECONNREFUSED");
  });
  const res = await proxy("/devices");
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { error: "proxy error" });
});

test("proxy assumes JSON when the API sends no content type", async (t) => {
  fakeFetch(t, () => new Response(null, { status: 204 }));
  assert.equal((await proxy("/devices")).headers.get("content-type"), "application/json");
});
