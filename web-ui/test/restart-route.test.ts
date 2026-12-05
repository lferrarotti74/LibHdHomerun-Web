import assert from "node:assert/strict";
import { beforeEach, test, type TestContext } from "node:test";
import "./support/resolve.ts";

const { POST } = await import("../src/app/device/restart/route.ts");

beforeEach(() => {
  delete process.env.API_BASE_URL;
  delete process.env.NEXT_REDIRECT_BASE;
});

// Answers each API path, records the calls and skips the waits between scan checks
function fakeApi(t: TestContext, replies: Record<string, () => Response>) {
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: URL) => {
    const { pathname } = new URL(url);
    calls.push(pathname);
    return replies[pathname]?.() ?? Response.json({});
  });
  t.mock.method(globalThis, "setTimeout", (done: () => void) => queueMicrotask(done));
  return calls;
}

function post(fields: Record<string, string>, headers: Record<string, string> = {}) {
  const body = new URLSearchParams(fields);
  return POST(new Request("http://web.test/device/restart", { method: "POST", body, headers }));
}

const ready = () => Response.json({ ready: true });
const started = () => Response.json({ ok: true });
const running = () => Response.json({ state: "running" });

test("saves the channel list, restarts and starts a scan", async (t) => {
  const calls = fakeApi(t, {
    "/sys/restart/wait": ready,
    "/lineup/scan/start": started,
    "/lineup/scan/parsed": running,
  });
  const res = await post({ ip: "192.0.2.1" });
  assert.deepEqual(await res.json(), { ready: true, scanning: true });
  assert.deepEqual(calls, ["/lineup/snapshot", "/sys/restart/wait", "/lineup/scan/start", "/lineup/scan/parsed"]);
});

for (const [name, state] of [
  ["refuses the state request", () => new Response("{}", { status: 500 })],
  ["reports no state", () => Response.json({})],
] as const) {
  test(`reports a scan that did not start when the API ${name}`, async (t) => {
    fakeApi(t, {
      "/sys/restart/wait": ready,
      "/lineup/scan/start": () => new Response("{}", { status: 500 }),
      "/lineup/scan/parsed": state,
    });
    assert.deepEqual(await (await post({ ip: "192.0.2.1" })).json(), { ready: true, scanning: false });
  });
}

test("does not scan a device that did not come back", async (t) => {
  const calls = fakeApi(t, { "/sys/restart/wait": () => Response.json({ ready: false }) });
  assert.deepEqual(await (await post({ ip: "192.0.2.1" })).json(), { ready: false, scanning: false });
  assert.ok(!calls.includes("/lineup/scan/start"));
});

test("reports an unreadable API answer", async (t) => {
  fakeApi(t, { "/sys/restart/wait": () => new Response("not json") });
  const res = await post({ ip: "192.0.2.1" });
  assert.equal(res.status, 500);
  assert.match((await res.json()).error, /SyntaxError/);
});

test("refuses a missing address or another website", async (t) => {
  const calls = fakeApi(t, {});
  assert.equal((await post({})).status, 400);
  assert.equal((await post({ ip: "192.0.2.1" }, { origin: "http://evil.test" })).status, 403);
  assert.equal(calls.length, 0);
});
