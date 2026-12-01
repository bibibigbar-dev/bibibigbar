import { HouseholdApp } from "@/components/household/household-app";
import "@/components/household/household.css";
import { requireAdminPage } from "@/lib/blog/guard";
import { loadHouseholdSnapshot } from "@/lib/household/repository";

export const dynamic = "force-dynamic";
export const metadata = { title: "가계부 캘린더" };

export default async function AdminHouseholdCalendarPage() {
  await requireAdminPage("/admin/household/calendar");
  const snapshot = await loadHouseholdSnapshot();

  return (
    <div className="container pt-4 pb-8 sm:pt-6 sm:pb-10">
      <HouseholdApp initial={snapshot} />
    </div>
  );
}
