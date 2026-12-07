import { NextRequest } from "next/server";
import { authorize } from "@/lib/adminApi/guard";
import { badRequest, handle, ok, unprocessable } from "@/lib/adminApi/envelope";
import { ifMatchVersion, limitWrites } from "@/lib/adminApi/request";
import { parseObject, readBody } from "@/lib/adminApi/validate";
import { trackShape } from "@/lib/labs/schema";
import { deleteRow, getRow, shape, updateRow } from "@/lib/adminApi/docStore";
import { withoutUndefined } from "@/lib/adminApi/engagementStore";
import { challengesOfTrack, trackParam } from "@/lib/adminApi/labsStore";
import { writeAudit } from "@/lib/adminApi/audit";

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(req: NextRequest, props: Ctx) {
  const params = await props.params;
  return handle(async () => { await authorize(req, "labs:read"); return ok(shape(await getRow("lab_track", trackParam(params.slug)))); });
}

export async function PATCH(req: NextRequest, props: Ctx) {
  const params = await props.params;
  return handle(async () => {
    const actor = await authorize(req, "labs:write");
    await limitWrites(actor);
    const slug = trackParam(params.slug);
    const version = ifMatchVersion(req);
    const change = withoutUndefined(parseObject(await readBody(req), trackShape(true)));
    if (!Object.keys(change).length) throw badRequest("Nothing to change");
    const before = await getRow("lab_track", slug);
    const updated = await updateRow("lab_track", slug, version, { doc: { ...before.doc, ...change } }, actor.id);
    await writeAudit({ actor, action: "update", resource: "lab_track", resourceId: slug, before: shape(before), after: shape(updated) });
    return ok(shape(updated));
  });
}

export async function DELETE(req: NextRequest, props: Ctx) {
  const params = await props.params;
  return handle(async () => {
    const actor = await authorize(req, "labs:write");
    await limitWrites(actor);
    const slug = trackParam(params.slug);
    const before = await getRow("lab_track", slug);
    if (before.status === "published") throw unprocessable("A published track cannot be deleted. Archive it first");
    if ((await challengesOfTrack(slug)).length) throw unprocessable("This track still has challenges. Delete or move them first");
    await deleteRow("lab_track", slug);
    await writeAudit({ actor, action: "delete", resource: "lab_track", resourceId: slug, before: shape(before) });
    return ok({ deleted: slug });
  });
}
