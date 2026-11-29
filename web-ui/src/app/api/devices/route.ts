import { NextRequest } from "next/server";
import { proxy } from "@/lib/api";

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams;
  const params: Record<string, string> = {};
  const ip = query.get("ip");
  if (ip) params.ip = ip;
  return proxy("/devices", params);
}
