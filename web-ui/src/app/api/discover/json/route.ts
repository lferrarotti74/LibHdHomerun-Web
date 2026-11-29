import { NextRequest } from "next/server";
import { proxy } from "@/lib/api";

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams;
  const ip = query.get("ip");
  if (!ip) return Response.json({ error: "ip query param required" }, { status: 400 });
  const params: Record<string, string> = { ip };
  return proxy("/discover/json", params);
}
