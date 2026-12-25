type RouteContext = { params: Promise<{ id: string }> };

// TODO: Return scan status JSON.
export async function GET(_request: Request, _context: RouteContext): Promise<Response> {
  return Response.json({ todo: true }, { status: 501 });
}

// TODO: Delete the scan and return JSON.
export async function DELETE(_request: Request, _context: RouteContext): Promise<Response> {
  return Response.json({ todo: true }, { status: 501 });
}
