// Server-side access to api-service. Import only from server components and route
// handlers: the API key must never reach the browser. The variables are read at
// request time (no NEXT_PUBLIC_ prefix), so nothing is baked into the build.
const DEFAULT_API_BASE = "http://hdhomerun-api:8000";

export function apiFetch(path: string, params: Record<string, string> = {}, init: RequestInit = {}) {
  let base = process.env.API_BASE_URL || DEFAULT_API_BASE;
  while (base.endsWith("/")) base = base.slice(0, -1);
  const url = new URL(`${base}${path}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const headers = new Headers(init.headers);
  const key = process.env.API_SERVICE_KEY;
  if (key) headers.set("X-API-Key", key);
  return fetch(url, { cache: "no-store", ...init, headers });
}

// Forward a request to the API and return its response unchanged.
export async function proxy(path: string, params: Record<string, string> = {}, init: RequestInit = {}) {
  try {
    const res = await apiFetch(path, params, init);
    const contentType = res.headers.get("content-type") || "application/json";
    return new Response(await res.text(), { status: res.status, headers: { "content-type": contentType } });
  } catch {
    return Response.json({ error: "proxy error" }, { status: 500 });
  }
}
