import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { REF_COOKIE, REMEMBER_COOKIE, applyRememberPolicy } from "@/lib/supabase/cookies";

const PROTECTED = ["/home", "/bonus", "/scan", "/rewards", "/activity", "/profile", "/notifications", "/invite", "/staff", "/admin"];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;

  const remember = request.cookies.get(REMEMBER_COOKIE)?.value !== "0";
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, applyRememberPolicy(options, remember)),
        );
      },
    },
  });

  // Refreshes the session token if needed. Do not remove.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Invite links (?ref=CODE): remember the code so it survives navigation and app install.
  const ref = request.nextUrl.searchParams.get("ref")?.trim().toUpperCase();
  if (ref && /^[A-Z0-9]{4,16}$/.test(ref) && !user) {
    response.cookies.set(REF_COOKIE, ref, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
  }

  const path = request.nextUrl.pathname;
  if (!user && PROTECTED.some((p) => path === p || path.startsWith(p + "/"))) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    const redirect = NextResponse.redirect(login);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|staff.webmanifest|icons/|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
