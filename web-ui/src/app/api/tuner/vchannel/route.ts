import { NextRequest } from "next/server";
import { proxy } from "@/lib/api";

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams;
  const device = query.get("device");
  if (!device) return Response.json({ error: "device query param required" }, { status: 400 });
  const params: Record<string, string> = { device, tuner: query.get("tuner") || "0" };
  const vchannel = query.get("vchannel");
  if (vchannel) params.vchannel = vchannel;
  return proxy("/tuner/vchannel", params);
}
