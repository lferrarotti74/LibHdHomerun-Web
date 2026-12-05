// Lets Node's test runner import route handlers the way Next.js resolves them.
// Import this first, then load the route with a dynamic import().
import { registerHooks } from "node:module";

const src = new URL("../../src/", import.meta.url);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) return nextResolve(new URL(`${specifier.slice(2)}.ts`, src).href, context);
    if (specifier === "next/server") return nextResolve("next/server.js", context);
    return nextResolve(specifier, context);
  },
});
