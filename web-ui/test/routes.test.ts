import assert from "node:assert/strict";
import { afterEach, beforeEach, test, type TestContext } from "node:test";
import "./support/resolve.ts";

const { NextRequest } = await import("next/server");
const saved = { ...process.env };

beforeEach(() => {
  delete process.env.API_BASE_URL;
  delete process.env.API_SERVICE_KEY;
  delete process.env.NEXT_REDIRECT_BASE;
});

afterEach(() => {
  process.env = { ...saved };
});

function fakeFetch(t: TestContext, reply: () => Response = () => Response.json({ ok: true })) {
  const calls: { url: URL; init: RequestInit }[] = [];
  t.mock.method(globalThis, "fetch", async (url: URL, init: RequestInit) => {
    calls.push({ url: new URL(url), init });
    return reply();
  });
  return calls;
}

const load = (route: string) => import(`../src/app/api/${route}/route.ts`);
const request = (query: string, init: { method?: string; headers?: Record<string, string> } = {}) =>
  new NextRequest(`http://web.test/route${query}`, init);

// route and API path, query received, query forwarded
const forwarded: [string, string, string][] = [
  ["devices", "", ""],
  ["devices", "?ip=192.0.2.1", "?ip=192.0.2.1"],
  ["discover/json", "?ip=192.0.2.1", "?ip=192.0.2.1"],
  ["sys/hwmodel", "?device=d", "?device=d"],
  ["sys/model", "?device=d", "?device=d"],
  ["sys/version", "?device=d", "?device=d"],
  ["lineup/scan/parsed", "?device=d", "?device=d"],
  ["tuner/status", "?device=d", "?device=d&tuner=0"],
  ["tuner/streaminfo", "?device=d&tuner=1", "?device=d&tuner=1"],
  ["tuner/streaminfo", "?device=d", "?device=d&tuner=0"],
  ["tuner/target", "?device=d", "?device=d&tuner=0"],
  ["tuner/vchannel", "?device=d", "?device=d&tuner=0"],
  ["tuner/vchannel", "?device=d&vchannel=40", "?device=d&tuner=0&vchannel=40"],
  ["tuner/program/by_vchannel", "?device=d&vchannel=40", "?device=d&vchannel=40&tuner=0"],
];

for (const [route, query, expected] of forwarded) {
  test(`GET /api/${route}${query} is forwarded to the API`, async (t) => {
    const calls = fakeFetch(t);
    const { GET } = await load(route);
    const res = await GET(request(query));
    assert.equal(res.status, 200);
    assert.equal(calls[0].url.pathname, `/${route}`);
    assert.equal(calls[0].url.search, expected);
  });
}

// route, query with a required parameter missing
const incomplete: [string, string][] = [
  ["discover/json", ""],
  ["sys/hwmodel", ""],
  ["sys/model", ""],
  ["sys/version", ""],
  ["lineup/scan/parsed", ""],
  ["lineup/scan/sse", ""],
  ["tuner/status", ""],
  ["tuner/streaminfo", ""],
  ["tuner/target", ""],
  ["tuner/vchannel", ""],
  ["tuner/program/by_vchannel", "?device=d"],
  ["tuner/program/by_vchannel", "?vchannel=40"],
];

for (const [route, query] of incomplete) {
  test(`GET /api/${route}${query} is refused as incomplete`, async (t) => {
    const calls = fakeFetch(t);
    const { GET } = await load(route);
    assert.equal((await GET(request(query))).status, 400);
    assert.equal(calls.length, 0);
  });
}

test("a scan is started with a POST, from the antenna by default", async (t) => {
  const calls = fakeFetch(t);
  const { POST } = await load("lineup/scan/start");
  await POST(request("?ip=192.0.2.1", { method: "POST" }));
  await POST(request("?ip=192.0.2.1&source=Cable", { method: "POST" }));
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].url.search, "?ip=192.0.2.1&source=Antenna");
  assert.equal(calls[1].url.searchParams.get("source"), "Cable");
});

test("a scan is not started without an address or from another website", async (t) => {
  const calls = fakeFetch(t);
  const { POST } = await load("lineup/scan/start");
  assert.equal((await POST(request("", { method: "POST" }))).status, 400);
  const foreign = request("?ip=192.0.2.1", { method: "POST", headers: { origin: "http://evil.test" } });
  assert.equal((await POST(foreign)).status, 403);
  assert.equal(calls.length, 0);
});

test("the scan events are streamed through", async (t) => {
  const calls = fakeFetch(t, () => new Response("data: 1\n\n"));
  const { GET } = await load("lineup/scan/sse");
  const res = await GET(request("?ip=192.0.2.1"));
  assert.equal(res.headers.get("content-type"), "text/event-stream");
  assert.equal(await res.text(), "data: 1\n\n");
  assert.equal(calls[0].url.search, "?ip=192.0.2.1&interval=2.0");
});

test("the scan events report an API error", async (t) => {
  let reply = new Response("no", { status: 401 });
  fakeFetch(t, () => reply);
  const { GET } = await load("lineup/scan/sse");
  assert.equal((await GET(request("?ip=192.0.2.1"))).status, 401);
  reply = Response.error(); // a network error response has no status
  assert.equal((await GET(request("?ip=192.0.2.1"))).status, 502);
  t.mock.method(globalThis, "fetch", async () => {
    throw new Error("connect ECONNREFUSED");
  });
  const res = await GET(request("?ip=192.0.2.1"));
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { error: "proxy error" });
});
