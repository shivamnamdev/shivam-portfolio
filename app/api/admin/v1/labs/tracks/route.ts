import { NextRequest } from "next/server";
import { authorize } from "@/lib/adminApi/guard";
import { handle, ok } from "@/lib/adminApi/envelope";
import { limitWrites, listParams } from "@/lib/adminApi/request";
import { parseObject, readBody } from "@/lib/adminApi/validate";
import { TRACK_DEFAULTS, trackCreateShape } from "@/lib/labs/schema";
import { insertRow, listRows, shape } from "@/lib/adminApi/docStore";
import { withoutUndefined } from "@/lib/adminApi/engagementStore";
import { writeAudit } from "@/lib/adminApi/audit";

export async function GET(req: NextRequest) {
  return handle(async () => {
    await authorize(req, "labs:read");
    const { rows, next } = await listRows("lab_track", listParams(req));
    return ok({ items: rows.map(shape), nextCursor: next });
  });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    const actor = await authorize(req, "labs:write");
    await limitWrites(actor);
    const { slug, ...input } = parseObject(await readBody(req), trackCreateShape) as Record<string, unknown> & { slug: string };
    const doc = { ...TRACK_DEFAULTS, ...withoutUndefined(input) };
    const row = await insertRow("lab_track", slug, doc, actor.id);
    await writeAudit({ actor, action: "create", resource: "lab_track", resourceId: slug, after: shape(row) });
    return ok(shape(row), 201);
  });
}
