type RouteContext = { params: Promise<{ token: string }> };

// TODO: Resolve the token and stream public audio within its 48-hour TTL.
// Construct any Supabase admin client inside this handler, never at module scope.
export async function GET(_request: Request, _context: RouteContext): Promise<Response> {
  return Response.json({ todo: true }, { status: 501 });
}
