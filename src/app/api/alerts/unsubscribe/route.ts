import { NextResponse } from "next/server";
import { alertTokenSchema } from "@/lib/notifications/schemas";
import { unsubscribeByToken } from "@/lib/notifications/supabase-store";

export const dynamic = "force-dynamic";

/**
 * Supports BOTH:
 * 1) JSON POST from the /alerts/unsubscribe confirmation UI
 * 2) RFC 8058 One-Click Unsubscribe POST (`application/x-www-form-urlencoded`
 *    body `List-Unsubscribe=One-Click` with `?token=...` query parameter)
 *
 * Requires zero login and adds the address to `email_suppression_list`.
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  let rawToken = url.searchParams.get("token")?.trim() ?? "";

  if (!rawToken && contentType.includes("application/json")) {
    try {
      const body = (await request.json()) as { token?: unknown };
      if (typeof body.token === "string") rawToken = body.token.trim();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
  } else if (!rawToken && contentType.includes("application/x-www-form-urlencoded")) {
    try {
      const form = await request.formData();
      const field = form.get("token");
      if (typeof field === "string") rawToken = field.trim();
    } catch {
      // Ignore malformed body; fall through to token validation
    }
  }

  const parsed = alertTokenSchema.safeParse({ token: rawToken });
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid or missing unsubscribe token." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const outcome = await unsubscribeByToken(parsed.data.token);
  if (!outcome.ok) {
    return NextResponse.json(
      { error: outcome.error },
      { status: outcome.status, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(outcome.data, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
