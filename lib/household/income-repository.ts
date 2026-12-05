import { isSupabaseConfigured, supabaseProjectUrl } from "@/lib/blog/config";
import { analyzePaystubFile } from "./income-ai";
import { readPaystubFile, storePaystubFile } from "./income-storage";
import type { HouseholdIncomeDocument, HouseholdIncomeItem, HouseholdIncomeItemKind } from "./types";

interface DocumentRow {
  id: string;
  employer: string;
  employee_name: string;
  pay_period_start: string | null;
  pay_period_end: string | null;
  pay_date: string | null;
  check_number: string;
  gross_pay: number | string;
  net_pay: number | string;
  currency: string;
  region: string;
  file_name: string;
  file_mime: string;
  file_path: string;
  note: string;
  created_at: string;
  updated_at: string;
}

interface ItemRow {
  id: string;
  document_id: string;
  kind: string;
  name: string;
  amount: number | string;
  ytd_amount: number | string | null;
  sort_order: number;
  created_at: string;
}

function requireConfig() {
  const url = supabaseProjectUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase is not configured.");
  return { url, key };
}

async function rest<T>(path: string, init?: RequestInit): Promise<T> {
  const { url, key } = requireConfig();
  const response = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(init?.headers || {}),
    },
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Supabase ${response.status}: ${body.slice(0, 280)}`);
  }

  if (response.status === 204) return undefined as T;
  const text = await response.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

function num(value: number | string | null | undefined) {
  if (value == null || value === "") return 0;
  return typeof value === "number" ? value : Number(value);
}

function mapKind(value: string): HouseholdIncomeItemKind {
  if (value === "earning" || value === "deduction" || value === "contribution" || value === "other") return value;
  return "other";
}

function mapItem(row: ItemRow): HouseholdIncomeItem {
  return {
    id: row.id,
    documentId: row.document_id,
    kind: mapKind(row.kind),
    name: row.name,
    amount: num(row.amount),
    ytdAmount: row.ytd_amount == null ? null : num(row.ytd_amount),
    sortOrder: row.sort_order,
    createdAt: row.created_at,
  };
}

function mapDocument(row: DocumentRow, items: HouseholdIncomeItem[]): HouseholdIncomeDocument {
  return {
    id: row.id,
    employer: row.employer || "",
    employeeName: row.employee_name || "",
    payPeriodStart: row.pay_period_start,
    payPeriodEnd: row.pay_period_end,
    payDate: row.pay_date,
    checkNumber: row.check_number || "",
    grossPay: num(row.gross_pay),
    netPay: num(row.net_pay),
    currency: row.currency === "KRW" ? "KRW" : "USD",
    region: row.region === "KR" ? "KR" : "US",
    fileName: row.file_name,
    fileMime: row.file_mime,
    filePath: row.file_path,
    note: row.note || "",
    items,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function loadIncomeDocuments(): Promise<HouseholdIncomeDocument[]> {
  if (!isSupabaseConfigured()) return [];

  try {
    const [docs, items] = await Promise.all([
      rest<DocumentRow[]>("household_income_documents?select=*&order=pay_date.desc.nullslast,created_at.desc&limit=100"),
      rest<ItemRow[]>("household_income_items?select=*&order=sort_order.asc&limit=2000"),
    ]);
    const byDoc = new Map<string, HouseholdIncomeItem[]>();
    for (const item of items.map(mapItem)) {
      const list = byDoc.get(item.documentId) || [];
      list.push(item);
      byDoc.set(item.documentId, list);
    }
    return docs.map((doc) => mapDocument(doc, byDoc.get(doc.id) || []));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("404") || message.includes("PGRST205") || message.includes("Could not find the table")) {
      return [];
    }
    throw error;
  }
}

export async function uploadAndAnalyzePaystub(file: Blob, fileName: string) {
  const stored = await storePaystubFile(file, fileName);
  const parsed = await analyzePaystubFile(stored.bytes, stored.fileMime);
  const id = `hid-${crypto.randomUUID()}`;
  const now = new Date().toISOString();

  const rows = await rest<DocumentRow[]>("household_income_documents?on_conflict=id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: JSON.stringify({
      id,
      employer: parsed.employer,
      employee_name: parsed.employeeName,
      pay_period_start: parsed.payPeriodStart,
      pay_period_end: parsed.payPeriodEnd,
      pay_date: parsed.payDate,
      check_number: parsed.checkNumber,
      gross_pay: parsed.grossPay,
      net_pay: parsed.netPay,
      currency: parsed.currency,
      region: parsed.region,
      file_name: stored.fileName,
      file_mime: stored.fileMime,
      file_path: stored.filePath,
      note: parsed.note,
      created_at: now,
      updated_at: now,
    }),
  });

  const itemRows = parsed.items.map((item, index) => ({
    id: `hii-${crypto.randomUUID()}`,
    document_id: id,
    kind: item.kind,
    name: item.name,
    amount: item.amount,
    ytd_amount: item.ytdAmount,
    sort_order: index,
    created_at: now,
  }));

  let savedItems: ItemRow[] = [];
  if (itemRows.length) {
    savedItems = await rest<ItemRow[]>("household_income_items", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(itemRows),
    });
  }

  return mapDocument(rows[0], (savedItems || []).map(mapItem));
}

export async function deleteIncomeDocument(id: string) {
  await rest(`household_income_documents?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function getIncomeDocumentFile(id: string) {
  const rows = await rest<DocumentRow[]>(
    `household_income_documents?id=eq.${encodeURIComponent(id)}&select=*&limit=1`
  );
  const doc = rows[0];
  if (!doc) throw new Error("Paystub not found.");
  const bytes = await readPaystubFile(doc.file_path);
  return {
    bytes,
    fileName: doc.file_name,
    fileMime: doc.file_mime,
  };
}
