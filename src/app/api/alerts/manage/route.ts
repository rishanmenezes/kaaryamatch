import { NextResponse } from "next/server";
import {
  alertManageUpdateSchema,
  alertTokenSchema,
} from "@/lib/notifications/schemas";
import {
  getSubscriptionManageView,
  updateSubscriptionByManageToken,
} from "@/lib/notifications/supabase-store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  // Prefer header over query string so tokens are not leaked into server/CDN logs
  const headerToken = request.headers.get("x-alert-token")?.trim() ?? "";
  const parsed = alertTokenSchema.safeParse({ token: headerToken });
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Missing or invalid preference token." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const outcome = await getSubscriptionManageView(parsed.data.token);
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
      { error: "Invalid preference token format." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const outcome = await getSubscriptionManageView(parsed.data.token);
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

export async function PATCH(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const parsed = alertManageUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid preference update request.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const outcome = await updateSubscriptionByManageToken(parsed.data);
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
