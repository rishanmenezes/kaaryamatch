import { NextResponse } from "next/server";
import { alertTokenSchema } from "@/lib/notifications/schemas";
import { verifyAlertSubscriptionToken } from "@/lib/notifications/supabase-store";

export const dynamic = "force-dynamic";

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

  const parsed = alertTokenSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid verification token format." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const outcome = await verifyAlertSubscriptionToken(parsed.data.token);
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
