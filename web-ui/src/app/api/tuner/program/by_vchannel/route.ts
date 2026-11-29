import { NextRequest } from "next/server";
import { proxy } from "@/lib/api";

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams;
  const device = query.get("device");
  const vchannel = query.get("vchannel");
  if (!device || !vchannel) return Response.json({ error: "device and vchannel are required" }, { status: 400 });
  const params: Record<string, string> = { device, vchannel, tuner: query.get("tuner") || "0" };
  return proxy("/tuner/program/by_vchannel", params);
}
