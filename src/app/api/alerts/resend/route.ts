import { NextResponse } from "next/server";
import { alertResendSchema } from "@/lib/notifications/schemas";
import { resendVerificationEmail } from "@/lib/notifications/supabase-store";

export const dynamic = "force-dynamic";

function extractClientIpKey(request: Request): string {
  const netlifyIp = request.headers.get("x-nf-client-connection-ip");
  if (netlifyIp?.trim()) return netlifyIp.trim().slice(0, 64);
  const realIp = request.headers.get("x-real-ip");
  if (realIp?.trim()) return realIp.trim().slice(0, 64);
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim().slice(0, 64) || "unknown";
  return "unknown";
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const parsed = alertResendSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const outcome = await resendVerificationEmail(
    parsed.data.email,
    extractClientIpKey(request)
  );
  if (!outcome.ok) {
    return NextResponse.json(
      { error: outcome.error },
      { status: outcome.status, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(outcome.data, {
    status: 202,
    headers: { "Cache-Control": "no-store" },
  });
}
