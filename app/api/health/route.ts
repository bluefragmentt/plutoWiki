import { json } from "@/lib/api";
import { dataDirReady } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function GET() {
  const dataReady = await dataDirReady();
  return json({ ok: dataReady, service: "wiki", time: new Date().toISOString() }, dataReady ? 200 : 503);
}
