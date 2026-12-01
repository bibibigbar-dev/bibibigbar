import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/queries";
import { loadHouseholdSnapshot } from "@/lib/household/repository";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const snapshot = await loadHouseholdSnapshot();
  return NextResponse.json(snapshot);
}
