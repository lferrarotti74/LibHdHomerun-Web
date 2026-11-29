import { NextRequest } from "next/server";
import { proxy } from "@/lib/api";
import { crossOriginResponse, isSameOrigin } from "@/lib/same-origin";

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return crossOriginResponse();
  const query = req.nextUrl.searchParams;
  const ip = query.get("ip");
  if (!ip) return Response.json({ error: "ip query param required" }, { status: 400 });
  const params: Record<string, string> = { ip, source: query.get("source") || "Antenna" };
  return proxy("/lineup/scan/start", params, { method: "POST" });
}
