// TODO: Return service health JSON.
export async function GET(): Promise<Response> {
  return Response.json({ todo: true }, { status: 501 });
}
