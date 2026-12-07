import { NextRequest } from "next/server";
import { authorize } from "@/lib/adminApi/guard";
import { badRequest, handle, ok } from "@/lib/adminApi/envelope";
import { limitWrites, listParams } from "@/lib/adminApi/request";
import { optional, parseObject, readBody, slug as slugCheck } from "@/lib/adminApi/validate";
import { CHALLENGE_DEFAULTS, assertChallenge, challengeShape as fieldChecks } from "@/lib/labs/schema";
import type { ChallengeBody, LabKind } from "@/lib/labs/types";
import { getRow, insertRow, listRows } from "@/lib/adminApi/docStore";
import { withoutUndefined } from "@/lib/adminApi/engagementStore";
import { newChallengeDoc } from "@/lib/adminApi/labs";
import { challengeNote, challengeShape, trackParam } from "@/lib/adminApi/labsStore";
import { writeAudit } from "@/lib/adminApi/audit";

export async function GET(req: NextRequest) {
  return handle(async () => {
    await authorize(req, "labs:read");
    const trackSlug = new URL(req.url).searchParams.get("trackSlug");
    const { rows, next } = await listRows("lab_challenge", listParams(req), trackSlug ? (q) => q.eq("doc->>trackSlug", trackParam(trackSlug)) : undefined);
    return ok({ items: rows.map(challengeShape), nextCursor: next });
  });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    const actor = await authorize(req, "labs:write");
    await limitWrites(actor);
    const raw = await readBody(req);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw badRequest("Request body must be a JSON object");
    const { slug, trackSlug, ...rest } = raw as Record<string, unknown>;
    const head = parseObject({ slug, trackSlug }, { slug: slugCheck, trackSlug: slugCheck });
    const track = await getRow("lab_track", head.trackSlug);            // 404 when the track does not exist
    const kind = (track.doc as { kind: LabKind }).kind;
    // the author gives the content; points, order, open, tags and hints have defaults
    const shape = Object.fromEntries(Object.entries(fieldChecks(kind)).map(([k, c]) => [k, k in CHALLENGE_DEFAULTS ? optional(c) : c]));
    const input = withoutUndefined(parseObject(rest, shape)) as Partial<ChallengeBody>;
    const body = { ...CHALLENGE_DEFAULTS, ...input } as ChallengeBody;
    assertChallenge(kind, body);
    const row = await insertRow("lab_challenge", head.slug, newChallengeDoc(head.trackSlug, kind, body) as unknown as Record<string, unknown>, actor.id);
    await writeAudit({ actor, action: "create", resource: "lab_challenge", resourceId: head.slug, after: challengeNote(row) });
    return ok(challengeShape(row), 201);
  });
}
