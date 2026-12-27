import { z } from "zod";
import { getSessionUser, unauthorizedResponse } from "@/lib/auth/session";
import { errorCode } from "@/lib/errors";
import { personLabelSchema } from "@/lib/records";
import { runWithSarvamContext } from "@/lib/sarvam/attempt";
import { SarvamBusyError, SarvamError } from "@/lib/sarvam/calls";
import { getServices } from "@/lib/services";
import {
  createShareLink,
  prepareFamilyAudio,
  ShareWorkflowError,
} from "@/lib/share/workflow";
import { refuseVisitor } from "@/lib/visitor-limit";

type RouteContext = { params: Promise<{ id: string }> };

/** In a header, because servers log addresses and a name must not be in a log (P4). */
const PERSON_HEADER = "x-prescription-person";

/** Undefined for the saved name, null for nobody. Throws on what is not a name. JSON, so that nobody is not an empty header. */
function wantedPerson(headers: Headers): string | null | undefined {
  const sent = headers.get(PERSON_HEADER);
  if (sent === null) return undefined;
  const person: unknown = JSON.parse(decodeURIComponent(sent));
  return person === "" ? null : personLabelSchema.parse(person);
}

const shareBodySchema = z.strictObject({
  person: z.string().trim().max(40).nullable().optional(),
});

function errorStatus(error: unknown): number {
  if (error instanceof ShareWorkflowError) {
    return error.code === "not_ready" ? 409 : 503;
  }
  if (error instanceof SarvamBusyError) return 429;
  if (error instanceof SarvamError) return error.status === 429 ? 429 : 503;
  return 503;
}

function errorResponse(error: unknown): Response {
  const status = errorStatus(error);
  const code = error instanceof ShareWorkflowError ? error.code : "unavailable";
  if (status === 503) console.error(`share: unavailable (${errorCode(error)})`);
  return Response.json({ error: code }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;
  const { id } = await context.params;
  const secret = request.headers.get("x-prescription-secret");
  const url = new URL(request.url);
  let person: string | null | undefined;
  try {
    person = wantedPerson(request.headers);
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  try {
    const prepared = await runWithSarvamContext(
      { route: "/api/scan/[id]/share", scanId: id },
      () => prepareFamilyAudio(id, secret, person, user.id),
    );
    if (!prepared) return Response.json({ error: "not_found" }, { status: 404 });

    if (url.searchParams.get("download") === "1" && prepared.mode === "combined") {
      if (prepared.data) {
        return new Response(new Uint8Array(prepared.data), {
          status: 200,
          headers: {
            "Content-Type": prepared.contentType || "audio/mp4",
            "Content-Disposition": `attachment; filename="${prepared.filename}"`,
            "Cache-Control": "no-store",
          },
        });
      }
      const file = await getServices().storage.read(prepared.audioPath);
      if (!file) return Response.json({ error: "not_found" }, { status: 404 });
      return new Response(file.body, {
        status: 200,
        headers: {
          "Content-Type": file.contentType || prepared.contentType || "audio/mp4",
          "Content-Disposition": `attachment; filename="${prepared.filename}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const { data: _omitted, ...jsonPrepared } = prepared.mode === "combined" ? prepared : { ...prepared, data: undefined };
    void _omitted;
    return Response.json(jsonPrepared, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request, context: RouteContext): Promise<Response> {
  const user = await getSessionUser(request);
  if (!user) return unauthorizedResponse();
  const refusal = await refuseVisitor(request, "files");
  if (refusal) return refusal;
  const { id } = await context.params;

  let person: string | null | undefined;
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "invalid_request" }, { status: 400 });
    }
    const parsed = shareBodySchema.safeParse(body);
    if (!parsed.success) return Response.json({ error: "invalid_request" }, { status: 400 });
    person = parsed.data.person;
  }

  try {
    const created = await createShareLink(id, request.headers.get("x-prescription-secret"), person, user.id);
    if (!created) return Response.json({ error: "not_found" }, { status: 404 });
    return Response.json(created, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
