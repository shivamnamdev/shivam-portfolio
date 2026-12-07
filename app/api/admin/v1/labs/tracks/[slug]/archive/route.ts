import { NextRequest } from "next/server";
import { authorize } from "@/lib/adminApi/guard";
import { handle } from "@/lib/adminApi/envelope";
import { limitWrites } from "@/lib/adminApi/request";
import { trackParam } from "@/lib/adminApi/labsStore";
import { changeStatus } from "@/lib/adminApi/actions";

export async function POST(req: NextRequest, props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  return handle(async () => {
    const actor = await authorize(req, "labs:write");
    await limitWrites(actor);
    return changeStatus("lab_track", trackParam(params.slug), "archive", actor);
  });
}
