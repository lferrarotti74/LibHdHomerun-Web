import assert from "node:assert/strict";
import { test } from "node:test";
import { requestRestart } from "../src/lib/restart.ts";

const reply = (body: unknown, ok = true) => async () => ({ ok, json: async () => body });
const message = async (post: Parameters<typeof requestRestart>[1]) => {
  const result = await requestRestart("192.0.2.1", post);
  return "error" in result ? result.error : result.next;
};

test("opens the scan progress once the scan runs", async () => {
  assert.equal(await message(reply({ ready: true, scanning: true })), "/device?ip=192.0.2.1&scan=1");
});

test("reports a scan that did not start", async () => {
  assert.equal(await message(reply({ ready: true, scanning: false })), "/device?ip=192.0.2.1&scan=failed");
});

test("reports a device that did not come back", async () => {
  assert.match(await message(reply({ ready: false, scanning: false })), /did not come back/);
});

test("reports a refused request", async () => {
  assert.match(await message(reply({ error: "x" }, false)), /request failed/);
});

test("reports a lost connection", async () => {
  const lost = async () => {
    throw new TypeError("NetworkError");
  };
  assert.match(await message(lost), /Lost contact/);
});
