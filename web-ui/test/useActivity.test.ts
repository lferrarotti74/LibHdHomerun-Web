import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import "./support/resolve.ts";

const { useActivity } = await import("../src/app/device/useActivity.ts");

test("the server render starts idle", () => {
  function Probe() {
    return createElement("p", null, JSON.stringify(useActivity()));
  }
  assert.match(renderToString(createElement(Probe)), /restarting&quot;:false,&quot;scanning&quot;:null/);
});
