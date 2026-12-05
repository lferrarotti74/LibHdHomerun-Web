import assert from "node:assert/strict";
import { test } from "node:test";
import { formatBitrate, formatSavedAt } from "../src/lib/format.ts";

test("formats a bit rate in the largest fitting unit", () => {
  assert.equal(formatBitrate(0), "0 bps");
  assert.equal(formatBitrate(999), "999 bps");
  assert.equal(formatBitrate(1_000), "1.0 kbps");
  assert.equal(formatBitrate(4_232_256), "4.2 Mbps");
});

test("formats a saved time in UTC, to the minute", () => {
  assert.equal(formatSavedAt("2026-12-05T12:49:07+00:00"), "2026-12-05 12:49 UTC");
});
