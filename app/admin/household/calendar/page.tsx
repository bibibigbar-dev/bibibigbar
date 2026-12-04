import { HouseholdApp } from "@/components/household/household-app";
import "@/components/household/household.css";
import { requireAdminPage } from "@/lib/blog/guard";
import { getRequestLocale } from "@/lib/get-locale";
import { loadHouseholdSnapshot } from "@/lib/household/repository";

export const dynamic = "force-dynamic";
export const metadata = { title: "가계부 캘린더" };

export default async function AdminHouseholdCalendarPage() {
  await requireAdminPage("/admin/household/calendar");
  const [snapshot, locale] = await Promise.all([
    loadHouseholdSnapshot(),
    getRequestLocale(),
  ]);

  return (
    <div className="px-4 py-4 sm:px-6">
      <HouseholdApp initial={snapshot} locale={locale} />
    </div>
  );
}
