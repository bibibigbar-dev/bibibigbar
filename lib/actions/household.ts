"use server";

import { revalidatePath } from "next/cache";
import { requireAdminPage } from "@/lib/blog/guard";
import {
  addDebtPayment,
  deleteDebtPayment,
  deleteHouseholdEntry,
  loadHouseholdSnapshot,
  setHouseholdCompletion,
  updateHouseholdAccount,
  upsertHouseholdEntry,
} from "@/lib/household/repository";
import type { HouseholdEntryInput } from "@/lib/household/types";

function refresh() {
  revalidatePath("/admin/household/calendar");
}

export async function getHouseholdSnapshotAction() {
  await requireAdminPage("/admin/household/calendar");
  return loadHouseholdSnapshot();
}

export async function saveHouseholdEntryAction(input: HouseholdEntryInput) {
  await requireAdminPage("/admin/household/calendar");
  if (!input.name.trim()) throw new Error("Name is required.");
  if (!(input.amount > 0)) throw new Error("Amount must be greater than zero.");
  const entry = await upsertHouseholdEntry(input);
  refresh();
  return entry;
}

export async function deleteHouseholdEntryAction(id: string) {
  await requireAdminPage("/admin/household/calendar");
  await deleteHouseholdEntry(id);
  refresh();
}

export async function toggleHouseholdCompletionAction(entryId: string, occurDate: string, completed: boolean) {
  await requireAdminPage("/admin/household/calendar");
  await setHouseholdCompletion(entryId, occurDate, completed);
  refresh();
}

export async function updateHouseholdAccountAction(region: "US" | "KR", cashBalance: number, safetyBuffer: number) {
  await requireAdminPage("/admin/household/calendar");
  const account = await updateHouseholdAccount(region, cashBalance, safetyBuffer);
  refresh();
  return account;
}

export async function addDebtPaymentAction(input: {
  entryId: string;
  paidOn: string;
  amount: number;
  interest?: number;
  note?: string;
}) {
  await requireAdminPage("/admin/household/calendar");
  const payment = await addDebtPayment(input);
  refresh();
  return payment;
}

export async function deleteDebtPaymentAction(id: string) {
  await requireAdminPage("/admin/household/calendar");
  await deleteDebtPayment(id);
  refresh();
}
