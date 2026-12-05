import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { saveLineup } from "../src/lib/lineup.ts";

function loggedErrors(t: TestContext) {
  const logged: string[] = [];
  t.mock.method(console, "error", (...args: unknown[]) => logged.push(args.join(" ")));
  return logged;
}

test("a successful save logs nothing", async (t) => {
  const logged = loggedErrors(t);
  await saveLineup(async () => ({ ok: true, status: 200 }));
  assert.deepEqual(logged, []);
});

test("a refused save is logged with its status", async (t) => {
  const logged = loggedErrors(t);
  await saveLineup(async () => ({ ok: false, status: 409 }));
  assert.deepEqual(logged, ["Could not save the channel list before the restart: API status 409"]);
});

test("an unreachable API is logged and does not throw", async (t) => {
  const logged = loggedErrors(t);
  await saveLineup(async () => {
    throw new Error("connect ECONNREFUSED");
  });
  assert.deepEqual(logged, ["Could not save the channel list before the restart: Error: connect ECONNREFUSED"]);
});
