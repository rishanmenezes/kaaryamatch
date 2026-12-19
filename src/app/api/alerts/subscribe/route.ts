import { NextResponse } from "next/server";
import { alertSubscribeSchema } from "@/lib/notifications/schemas";
import { subscribeToEmailAlerts } from "@/lib/notifications/supabase-store";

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

  const parsed = alertSubscribeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Please check the email address, filters, and explicit consent checkbox.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const outcome = await subscribeToEmailAlerts(parsed.data, extractClientIpKey(request));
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
