import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { DEMO_SESSION_COOKIE, getAuthMode, isPublicPath } from "@/lib/auth-config";

/**
 * Runs before every route: refreshes the Supabase session cookie and sends
 * signed-out visitors to /login. Real authorization happens on the server
 * (getCurrentUser + permission checks in every action).
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (isPublicPath(pathname)) return NextResponse.next();

  let response = NextResponse.next({ request });
  let signedIn = false;

  if (getAuthMode() === "supabase") {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (url && key) {
      const supabase = createServerClient(url, key, {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll: (list, headers) => {
            for (const { name, value } of list) request.cookies.set(name, value);
            response = NextResponse.next({ request });
            for (const { name, value, options } of list) response.cookies.set(name, value, options);
            for (const [k, v] of Object.entries(headers)) response.headers.set(k, v);
          },
        },
      });
      const { data } = await supabase.auth.getUser();
      signedIn = Boolean(data.user);
    }
  } else {
    signedIn = Boolean(request.cookies.get(DEMO_SESSION_COOKIE)?.value);
  }

  if (!signedIn) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Not signed in" }, { status: 401 });
    }
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(login);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:png|webp|svg|ico|json|js|txt|webmanifest)$).*)"],
};
