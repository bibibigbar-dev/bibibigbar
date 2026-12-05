"use server";

import { revalidatePath } from "next/cache";
import { requireAdminPage } from "@/lib/blog/guard";
import {
  deleteIncomeDocument,
  getIncomeDocumentFile,
  uploadAndAnalyzePaystub,
} from "@/lib/household/income-repository";

function refresh() {
  revalidatePath("/admin/household/calendar");
}

export async function uploadPaystubAction(formData: FormData) {
  await requireAdminPage("/admin/household/calendar");
  const file = formData.get("file");
  if (!(file instanceof File)) throw new Error("Choose a paystub file.");
  const document = await uploadAndAnalyzePaystub(file, file.name || "paystub.pdf");
  refresh();
  return document;
}

export async function deletePaystubAction(id: string) {
  await requireAdminPage("/admin/household/calendar");
  await deleteIncomeDocument(id);
  refresh();
}

export async function downloadPaystubAction(id: string) {
  await requireAdminPage("/admin/household/calendar");
  const file = await getIncomeDocumentFile(id);
  return {
    fileName: file.fileName,
    fileMime: file.fileMime,
    base64: Buffer.from(file.bytes).toString("base64"),
  };
}
