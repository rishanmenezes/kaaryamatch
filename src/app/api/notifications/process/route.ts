import { NextResponse } from "next/server";
import { z } from "zod";
import { siteConfig } from "@/config/site";
import { getNotificationSecurityConfig } from "@/lib/env";
import { verifySecretConstantTime } from "@/lib/notifications/tokens";
import { getDataContext } from "@/lib/repositories";
import { createEmptyOpportunityQuery } from "@/lib/filters";
import { processNotifications } from "@/lib/notifications/engine";
import {
  createSupabaseNotificationEngineStore,
  getConfiguredEmailProvider,
} from "@/lib/notifications/supabase-store";

export const dynamic = "force-dynamic";

const processBodySchema = z.object({
  mode: z
    .enum([
      "immediate",
      "daily_digest",
      "weekly_digest",
      "deadline_reminders",
      "company_alerts",
    ])
    .default("daily_digest"),
  deadlineWindowDays: z.number().int().min(1).max(14).default(3),
});

/**
 * Protected scheduled notification execution endpoint.
 * Fails closed: returns 503 if NOTIFICATION_CRON_SECRET or SUPABASE_SERVICE_ROLE_KEY
 * is absent, and 401 if the Bearer token does not match in constant time.
 */
export async function POST(request: Request) {
  const secCfg = getNotificationSecurityConfig();
  if (!secCfg.hasCronSecret || !secCfg.cronSecret) {
    return NextResponse.json(
      { error: "Notification processing is currently disabled." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const provided = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!verifySecretConstantTime(provided, secCfg.cronSecret)) {
    return NextResponse.json(
      { error: "Unauthorized." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const store = createSupabaseNotificationEngineStore();
  if (!store) {
    return NextResponse.json(
      { error: "Notification processing service is currently unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  let body: unknown = {};
  try {
    const rawText = await request.text();
    if (rawText.trim()) body = JSON.parse(rawText);
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const parsed = processBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid notification processing parameters." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const dataCtx = getDataContext();
  const isDeadlineMode = parsed.data.mode === "deadline_reminders";
  const collected: Awaited<ReturnType<typeof dataCtx.opportunities.search>>["items"] = [];
  const baseQuery = {
    ...createEmptyOpportunityQuery(),
    postedWithin:
      parsed.data.mode === "weekly_digest"
        ? ("7d" as const)
        : isDeadlineMode
          ? ("" as const)
          : ("24h" as const),
    sort: isDeadlineMode ? ("deadline" as const) : ("recent" as const),
    pageSize: 50,
  };

  for (let page = 1; page <= 10; page += 1) {
    const pageRes = await dataCtx.opportunities.search({ ...baseQuery, page });
    collected.push(...pageRes.items);
    if (page >= pageRes.totalPages || pageRes.items.length < 50) break;
  }

  const nowMs = Date.now();
  const windowEndMs = nowMs + parsed.data.deadlineWindowDays * 24 * 60 * 60 * 1000;
  const opportunitiesForMode = isDeadlineMode
    ? collected.filter((o) => {
        if (o.status === "closed" || o.status === "expired" || o.status === "archived") {
          return false;
        }
        if (!o.applicationDeadline) return false;
        const dMs = new Date(o.applicationDeadline).getTime();
        return Number.isFinite(dMs) && dMs >= nowMs && dMs <= windowEndMs;
      })
    : collected;

  const provider = getConfiguredEmailProvider();
  const result = await processNotifications({
    siteName: siteConfig.name,
    siteUrl: siteConfig.url,
    mode: parsed.data.mode,
    opportunities: opportunitiesForMode,
    store,
    provider,
    deadlineWindowDays: parsed.data.deadlineWindowDays,
  });

  return NextResponse.json(
    {
      ...result,
      emailProviderMode: provider.isLiveConfigured ? "live" : "test_mode",
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
