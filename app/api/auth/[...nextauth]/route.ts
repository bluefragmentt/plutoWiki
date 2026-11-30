import { NextResponse, type NextRequest } from "next/server";
import { getAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { handlers } = await getAuth();
  return handlers.GET(req);
}

export async function POST(req: NextRequest) {
  const { handlers } = await getAuth();
  return handlers.POST(req);
}
