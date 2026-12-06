import { NextRequest } from "next/server";
import { authorize } from "@/lib/adminApi/guard";
import { badRequest, handle, ok, unprocessable } from "@/lib/adminApi/envelope";
import { ifMatchVersion, limitWrites } from "@/lib/adminApi/request";
import { parseObject, readBody } from "@/lib/adminApi/validate";
import { assertChallenge, challengeShape as fieldChecks } from "@/lib/labs/schema";
import type { ChallengeBody } from "@/lib/labs/types";
import { deleteRow, getRow, updateRow } from "@/lib/adminApi/docStore";
import { withoutUndefined } from "@/lib/adminApi/engagementStore";
import { editDraft, type ChallengeDoc } from "@/lib/adminApi/labs";
import { challengeNote, challengeParam, challengeShape } from "@/lib/adminApi/labsStore";
import { writeAudit } from "@/lib/adminApi/audit";

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(req: NextRequest, props: Ctx) {
  const params = await props.params;
  return handle(async () => { await authorize(req, "labs:read"); return ok(challengeShape(await getRow("lab_challenge", challengeParam(params.slug)))); });
}

export async function PATCH(req: NextRequest, props: Ctx) {
  const params = await props.params;
  return handle(async () => {
    const actor = await authorize(req, "labs:write");
    await limitWrites(actor);
    const slug = challengeParam(params.slug);
    const version = ifMatchVersion(req);
    const before = await getRow("lab_challenge", slug);
    const doc = before.doc as unknown as ChallengeDoc;
    const change = withoutUndefined(parseObject(await readBody(req), fieldChecks(doc.kind, true))) as Partial<ChallengeBody>;
    if (!Object.keys(change).length) throw badRequest("Nothing to change");
    const next = editDraft(doc, change);
    assertChallenge(doc.kind, next.draft);
    const updated = await updateRow("lab_challenge", slug, version, { doc: next as unknown as Record<string, unknown> }, actor.id);
    await writeAudit({ actor, action: "update", resource: "lab_challenge", resourceId: slug, before: challengeNote(before), after: challengeNote(updated) });
    return ok(challengeShape(updated));
  });
}

export async function DELETE(req: NextRequest, props: Ctx) {
  const params = await props.params;
  return handle(async () => {
    const actor = await authorize(req, "labs:write");
    await limitWrites(actor);
    const slug = challengeParam(params.slug);
    const before = await getRow("lab_challenge", slug);
    if (before.status === "published") throw unprocessable("A published challenge cannot be deleted. Archive it first");
    await deleteRow("lab_challenge", slug);
    await writeAudit({ actor, action: "delete", resource: "lab_challenge", resourceId: slug, before: challengeNote(before) });
    return ok({ deleted: slug });
  });
}
