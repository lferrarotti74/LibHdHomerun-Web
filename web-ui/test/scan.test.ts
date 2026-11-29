import assert from "node:assert/strict";
import { test } from "node:test";
import { scanOutcome, startScanOnce } from "../src/lib/scan.ts";

// A fake device: states[i] is what it reports at the i-th status check
function fake(states: (string | null | Error)[], startFails = false) {
  const calls = { start: 0, state: 0 };
  return {
    calls,
    deps: {
      start: async () => {
        calls.start++;
        if (startFails) throw new Error("unreachable");
        return true;
      },
      state: async () => {
        const s = states[Math.min(calls.state++, states.length - 1)];
        if (s instanceof Error) throw s;
        return s;
      },
      sleep: async () => {},
    },
  };
}

test("one start when the scan is running at once", async () => {
  const { deps, calls } = fake(["running"]);
  assert.equal(await startScanOnce(deps), true);
  assert.equal(calls.start, 1);
});

test("one start when the device takes a few checks to report it", async () => {
  const { deps, calls } = fake(["complete", new Error("busy"), "running"]);
  assert.equal(await startScanOnce(deps), true);
  assert.equal(calls.start, 1);
});

test("starts again while no scan is seen running", async () => {
  const { deps, calls } = fake(["complete", "complete", "complete", "running"]);
  assert.equal(await startScanOnce(deps), true);
  assert.equal(calls.start, 2);
});

test("gives up after three attempts", async () => {
  const { deps, calls } = fake(["failed"], true);
  assert.equal(await startScanOnce(deps), false);
  assert.equal(calls.start, 3);
});

test("an earlier result is not taken for this scan", () => {
  assert.equal(scanOutcome("complete", false), "idle");
  assert.equal(scanOutcome("failed", false), "idle");
  assert.equal(scanOutcome("running", false), "running");
  assert.equal(scanOutcome("complete", true), "done");
  assert.equal(scanOutcome("failed", true), "failed");
  assert.equal(scanOutcome(null, false), "waiting");
});
