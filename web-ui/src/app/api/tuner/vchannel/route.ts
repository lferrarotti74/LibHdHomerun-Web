import { NextRequest, NextResponse } from "next/server";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://hdhomerun-api:8000";
const ENV_KEY = process.env.NEXT_PUBLIC_API_KEY || process.env.API_SERVICE_KEY || "";

export async function GET(req: NextRequest) {
  const device = req.nextUrl.searchParams.get("device");
  const tuner = req.nextUrl.searchParams.get("tuner") || "0";
  if (!device) {
    return NextResponse.json({ error: "device query param required" }, { status: 400 });
  }
  const inboundKey = req.nextUrl.searchParams.get("api_key") || req.headers.get("x-api-key") || "";
  const apiKey = inboundKey || ENV_KEY;
  try {
    const url = new URL(`${API_BASE}/tuner/vchannel`);
    url.searchParams.set("device", device);
    url.searchParams.set("tuner", tuner);
    const vch = req.nextUrl.searchParams.get("vchannel");
    if (vch) url.searchParams.set("vchannel", vch);
    if (apiKey) url.searchParams.set("api_key", apiKey);
    const res = await fetch(url.toString(), { cache: "no-store" });
    const contentType = res.headers.get("content-type") || "application/json";
    const bodyText = await res.text();
    return new Response(bodyText, { status: res.status, headers: { "content-type": contentType } });
  } catch (e: any) {
    return NextResponse.json({ error: "proxy error", detail: String(e?.message || e) }, { status: 500 });
  }
}