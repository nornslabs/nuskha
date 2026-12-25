type RouteContext = { params: Promise<{ id: string }> };

// TODO: Create and return the share token JSON.
export async function POST(_request: Request, _context: RouteContext): Promise<Response> {
  return Response.json({ todo: true }, { status: 501 });
}
