// Refuses state-changing requests that another website makes a visitor's browser send.
// Browsers add Origin to every cross-site POST; tools such as curl send none and are allowed.
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;

  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false; // includes the opaque origin "null"
  }

  const allowed = [request.headers.get("host"), request.headers.get("x-forwarded-host")];
  const redirectBase = process.env.NEXT_REDIRECT_BASE;
  if (redirectBase && URL.canParse(redirectBase)) allowed.push(new URL(redirectBase).host);
  return allowed.includes(originHost);
}

export function crossOriginResponse(): Response {
  return Response.json({ error: "cross-origin request refused" }, { status: 403 });
}
