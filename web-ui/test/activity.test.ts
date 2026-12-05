import assert from "node:assert/strict";
import { test } from "node:test";
import { getActivity, IDLE, setActivity, subscribeActivity } from "../src/lib/activity.ts";

test("tells listeners about changes only, until they leave", () => {
  let calls = 0;
  const leave = subscribeActivity(() => calls++);
  assert.deepEqual(getActivity(), IDLE);

  setActivity({ restarting: true });
  setActivity({ restarting: true });
  assert.equal(calls, 1);
  setActivity({ scanning: false });
  assert.deepEqual(getActivity(), { restarting: true, scanning: false });
  assert.equal(calls, 2);

  leave();
  setActivity({ restarting: false });
  assert.equal(calls, 2);
});
