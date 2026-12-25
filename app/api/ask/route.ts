// TODO: Parse and validate the question, call the answer workflow, and return JSON.
export async function POST(_request: Request): Promise<Response> {
  return Response.json({ todo: true }, { status: 501 });
}
