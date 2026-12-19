import type { Metadata } from "next";
import { getDataContext } from "@/lib/repositories";
import { Badge } from "@/components/ui/badge";
import { HiringCalendarView } from "@/components/calendar/hiring-calendar-view";

export const metadata: Metadata = {
  title: "Hiring Calendar",
  description:
    "Chronological IST schedule of walk-in interviews, off-campus drives, campus recruitment deadlines, and public-sector exam dates across India.",
  alternates: { canonical: "/hiring-calendar" },
};

export const dynamic = "force-dynamic";

export default async function HiringCalendarPage() {
  const ctx = getDataContext();
  const events = await ctx.events.list();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <div className="border-b border-border pb-6">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl">
            Hiring Calendar
          </h1>
          {ctx.isSampleMode ? (
            <Badge variant="warning">Sample fixtures</Badge>
          ) : null}
        </div>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-foreground-muted">
          Track walk-in interview windows, off-campus registration deadlines,
          campus nomination dates, and public-sector examination schedules. All
          timestamps are displayed in Indian Standard Time (IST).
        </p>
      </div>

      <div className="mt-6">
        <HiringCalendarView events={events} isSampleMode={ctx.isSampleMode} />
      </div>
    </div>
  );
}
