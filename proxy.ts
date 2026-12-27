import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_API_PREFIXES = [
  "/api/health",
  "/api/cleanup",
  "/api/cron/reminders",
  "/api/calls/schedule",
  "/api/calls/webhook",
  "/api/calls/inbound",
  "/api/tools",
];

const PROTECTED_PAGE_PREFIXES = ["/scan", "/conversations"];

function isPublicApi(pathname: string): boolean {
  return PUBLIC_API_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function isProtectedPage(pathname: string): boolean {
  return PROTECTED_PAGE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function isFakesEnabled(): boolean {
  if (process.env.NUSKHA_FAKES !== "1") return false;
  if (["production", "preview"].includes(process.env.VERCEL_ENV ?? "")) return false;
  return true;
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (isFakesEnabled()) {
    const forceSignedOut =
      request.headers.get("x-test-signed-out") === "1" ||
      request.cookies.get("nuskha_test_signed_out")?.value === "1";
    if (!forceSignedOut) return NextResponse.next();
    if (pathname.startsWith("/api/") && !isPublicApi(pathname)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
    }
    if (isProtectedPage(pathname)) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    if (pathname.startsWith("/api/") && !isPublicApi(pathname)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
    }
    if (isProtectedPage(pathname)) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    return response;
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    if (pathname.startsWith("/auth/")) {
      return response;
    }
    if (pathname.startsWith("/api/") && !isPublicApi(pathname)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
    }
    if (isProtectedPage(pathname)) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
  } else if (pathname === "/login") {
    return NextResponse.redirect(new URL("/app", request.url));
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|apple-icon.png|manifest.webmanifest|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|wav|m4a)$).*)",
  ],
};
