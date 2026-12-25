// TODO: Parse and validate the upload, call the scan workflow, and return JSON.
export async function POST(_request: Request): Promise<Response> {
  return Response.json({ todo: true }, { status: 501 });
}
