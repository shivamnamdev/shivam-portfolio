import { NextRequest } from "next/server";
import { handle } from "@/lib/adminApi/envelope";
import { challengeAction } from "@/lib/adminApi/labsStore";

export async function POST(req: NextRequest, props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  return handle(() => challengeAction(req, params.slug, "discard"));
}
