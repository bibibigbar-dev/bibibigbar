import { readFile } from "fs/promises";
import { join } from "path";
import { isSupabaseConfigured, supabaseProjectUrl } from "@/lib/blog/config";
import { loadIncomeDocuments } from "./income-repository";
import type {
  HouseholdAccount,
  HouseholdCompletion,
  HouseholdDebtPayment,
  HouseholdEntry,
  HouseholdEntryInput,
  HouseholdLoanPaymentType,
  HouseholdSettings,
  HouseholdSnapshot,
} from "./types";

function asLoanPaymentType(value: string | null | undefined): HouseholdLoanPaymentType | null {
  if (value === "principal" || value === "interest" || value === "combined") return value;
  return null;
}

interface EntryRow {
  id: string;
  name: string;
  amount: number | string;
  currency: string;
  region: string;
  kind: string;
  category: string;
  day_of_month: number;
  repeat_rule: string;
  once_date: string | null;
  day_of_week: number | null;
  start_date: string | null;
  end_date: string | null;
  note: string;
  debt_balance: number | string | null;
  debt_rate: number | string | null;
  credit_limit: number | string | null;
  loan_payment_type: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface CompletionRow {
  id: string;
  entry_id: string;
  occur_date: string;
  completed: boolean;
}

interface AccountRow {
  id: string;
  region: string;
  cash_balance: number | string;
  safety_buffer: number | string;
  updated_at: string;
}

interface PaymentRow {
  id: string;
  entry_id: string;
  paid_on: string;
  amount: number | string;
  interest: number | string;
  note: string;
  created_at: string;
}

interface SettingsRow {
  id: string;
  fx_usd_krw: number | string;
  updated_at: string;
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

function mapEntry(row: EntryRow): HouseholdEntry {
  // Legacy "debt" category: map to "loan" if has debtBalance, otherwise "card"
  let category = row.category || "other";
  if (category === "debt") {
    category = row.debt_balance != null && num(row.debt_balance) > 0 ? "loan" : "card";
  }

  let repeatRule: HouseholdEntry["repeatRule"] = "monthly";
  if (row.repeat_rule === "once") repeatRule = "once";
  else if (row.repeat_rule === "weekly") repeatRule = "weekly";
  else if (row.repeat_rule === "biweekly") repeatRule = "biweekly";

  return {
    id: row.id,
    name: row.name,
    amount: num(row.amount),
    currency: row.currency === "KRW" ? "KRW" : "USD",
    region: row.region === "KR" ? "KR" : "US",
    kind: row.kind === "income" ? "income" : "expense",
    category,
    dayOfMonth: row.day_of_month,
    repeatRule,
    onceDate: row.once_date,
    dayOfWeek: row.day_of_week,
    startDate: row.start_date,
    endDate: row.end_date,
    note: row.note || "",
    debtBalance: row.debt_balance == null ? null : num(row.debt_balance),
    debtRate: row.debt_rate == null ? null : num(row.debt_rate),
    creditLimit: row.credit_limit == null ? null : num(row.credit_limit),
    loanPaymentType: asLoanPaymentType(row.loan_payment_type),
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapCompletion(row: CompletionRow): HouseholdCompletion {
  return {
    id: row.id,
    entryId: row.entry_id,
    occurDate: row.occur_date,
    completed: row.completed,
  };
}

function mapAccount(row: AccountRow): HouseholdAccount {
  return {
    id: row.id,
    region: row.region === "KR" ? "KR" : "US",
    cashBalance: num(row.cash_balance),
    safetyBuffer: num(row.safety_buffer),
    updatedAt: row.updated_at,
  };
}

function mapPayment(row: PaymentRow): HouseholdDebtPayment {
  return {
    id: row.id,
    entryId: row.entry_id,
    paidOn: row.paid_on,
    amount: num(row.amount),
    interest: num(row.interest),
    note: row.note || "",
    createdAt: row.created_at,
  };
}

function mapSettings(row: SettingsRow): HouseholdSettings {
  return {
    id: row.id,
    fxUsdKrw: num(row.fx_usd_krw),
    updatedAt: row.updated_at,
  };
}

function emptySnapshot(setupSql?: string): HouseholdSnapshot {
  return {
    ready: false,
    settings: { id: "default", fxUsdKrw: 1380, updatedAt: new Date().toISOString() },
    accounts: [
      { id: "US", region: "US", cashBalance: 0, safetyBuffer: 0, updatedAt: new Date().toISOString() },
      { id: "KR", region: "KR", cashBalance: 0, safetyBuffer: 0, updatedAt: new Date().toISOString() },
    ],
    entries: [],
    completions: [],
    debtPayments: [],
    incomeDocuments: [],
    setupSql,
  };
}

async function readSetupSql() {
  try {
    return await readFile(
      join(process.cwd(), "supabase/migrations/20261130120000_household.sql"),
      "utf8"
    );
  } catch {
    return undefined;
  }
}

export async function loadHouseholdSnapshot(): Promise<HouseholdSnapshot> {
  if (!isSupabaseConfigured()) {
    return emptySnapshot(await readSetupSql());
  }

  try {
    const [settingsRows, accountRows, entryRows, completionRows, paymentRows, incomeDocuments] = await Promise.all([
      rest<SettingsRow[]>("household_settings?select=*&limit=1"),
      rest<AccountRow[]>("household_accounts?select=*&order=region.asc"),
      rest<EntryRow[]>("household_entries?select=*&is_active=eq.true&order=day_of_month.asc"),
      rest<CompletionRow[]>("household_completions?select=*&order=occur_date.desc&limit=500"),
      rest<PaymentRow[]>("household_debt_payments?select=*&order=paid_on.desc&limit=200"),
      loadIncomeDocuments(),
    ]);

    return {
      ready: true,
      settings: settingsRows[0]
        ? mapSettings(settingsRows[0])
        : { id: "default", fxUsdKrw: 1380, updatedAt: new Date().toISOString() },
      accounts: accountRows.map(mapAccount),
      entries: entryRows.map(mapEntry),
      completions: completionRows.map(mapCompletion),
      debtPayments: paymentRows.map(mapPayment),
      incomeDocuments,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[loadHouseholdSnapshot] Error:", message);
    if (error instanceof Error) {
      console.error("[loadHouseholdSnapshot] Stack:", error.stack);
    }
    if (message.includes("404") || message.includes("PGRST205") || message.includes("Could not find the table")) {
      return emptySnapshot(await readSetupSql());
    }
    throw error;
  }
}

export async function upsertHouseholdEntry(input: HouseholdEntryInput) {
  const id = input.id || `he-${crypto.randomUUID()}`;
  const currency = input.region === "KR" ? "KRW" : "USD";
  const now = new Date().toISOString();
  const rows = await rest<EntryRow[]>("household_entries?on_conflict=id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: JSON.stringify({
      id,
      name: input.name.trim(),
      amount: input.amount,
      currency,
      region: input.region,
      kind: input.kind,
      category: input.category,
      day_of_month: input.dayOfMonth,
      repeat_rule: input.repeatRule,
      once_date: input.repeatRule === "once" ? input.onceDate || null : null,
      day_of_week: (input.repeatRule === "weekly" || input.repeatRule === "biweekly") ? input.dayOfWeek ?? null : null,
      start_date: input.startDate || null,
      end_date: input.endDate || null,
      note: input.note || "",
      debt_balance: input.debtBalance ?? null,
      debt_rate: input.debtRate ?? null,
      credit_limit: input.creditLimit ?? null,
      loan_payment_type:
        input.category === "loan" && input.region === "KR" ? input.loanPaymentType || "combined" : null,
      is_active: true,
      updated_at: now,
      created_at: now,
    }),
  });
  return mapEntry(rows[0]);
}

export async function deleteHouseholdEntry(id: string) {
  await rest(`household_entries?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ is_active: false, updated_at: new Date().toISOString() }),
  });
}

export async function setHouseholdCompletion(entryId: string, occurDate: string, completed: boolean) {
  if (!completed) {
    await rest(
      `household_completions?entry_id=eq.${encodeURIComponent(entryId)}&occur_date=eq.${encodeURIComponent(occurDate)}`,
      { method: "DELETE" }
    );
    return;
  }

  await rest("household_completions?on_conflict=entry_id,occur_date", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      id: `hc-${crypto.randomUUID()}`,
      entry_id: entryId,
      occur_date: occurDate,
      completed: true,
    }),
  });
}

export async function updateHouseholdAccount(region: "US" | "KR", cashBalance: number, safetyBuffer: number) {
  const rows = await rest<AccountRow[]>(`household_accounts?id=eq.${region}`, {
    method: "PATCH",
    body: JSON.stringify({
      cash_balance: cashBalance,
      safety_buffer: safetyBuffer,
      updated_at: new Date().toISOString(),
    }),
  });
  return mapAccount(rows[0]);
}

export async function addDebtPayment(input: {
  entryId: string;
  paidOn: string;
  amount: number;
  interest?: number;
  note?: string;
}) {
  const rows = await rest<PaymentRow[]>("household_debt_payments", {
    method: "POST",
    body: JSON.stringify({
      id: `hd-${crypto.randomUUID()}`,
      entry_id: input.entryId,
      paid_on: input.paidOn,
      amount: input.amount,
      interest: input.interest || 0,
      note: input.note || "",
    }),
  });

  const entryRows = await rest<EntryRow[]>(`household_entries?id=eq.${encodeURIComponent(input.entryId)}&select=*`);
  const entry = entryRows[0];
  if (entry && entry.debt_balance != null) {
    const next = Math.max(0, num(entry.debt_balance) - input.amount);
    await rest(`household_entries?id=eq.${encodeURIComponent(input.entryId)}`, {
      method: "PATCH",
      body: JSON.stringify({ debt_balance: next, updated_at: new Date().toISOString() }),
    });
  }

  return mapPayment(rows[0]);
}

export async function deleteDebtPayment(id: string) {
  await rest(`household_debt_payments?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
}
