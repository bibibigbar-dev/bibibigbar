import { categoryMeta } from "./constants";
import type { HouseholdCompletion, HouseholdEntry, HouseholdRegion } from "./types";

export function daysInMonth(year: number, monthIndex: number) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function clampDay(year: number, monthIndex: number, day: number) {
  return Math.min(day, daysInMonth(year, monthIndex));
}

export function toDateKey(year: number, monthIndex: number, day: number) {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

export function parseDateKey(value: string) {
  const [y, m, d] = value.split("-").map(Number);
  return { year: y, monthIndex: m - 1, day: d };
}

export function occurrenceForMonth(entry: HouseholdEntry, year: number, monthIndex: number) {
  if (!entry.isActive) return null;
  if (entry.repeatRule === "once") {
    if (!entry.onceDate) return null;
    const parsed = parseDateKey(entry.onceDate);
    if (parsed.year !== year || parsed.monthIndex !== monthIndex) return null;
    return entry.onceDate;
  }
  const day = clampDay(year, monthIndex, entry.dayOfMonth);
  return toDateKey(year, monthIndex, day);
}

export function filterEntries(entries: HouseholdEntry[], region: HouseholdRegion) {
  if (region === "ALL") return entries;
  return entries.filter((entry) => entry.region === region);
}

export function monthOccurrences(
  entries: HouseholdEntry[],
  year: number,
  monthIndex: number,
  region: HouseholdRegion
) {
  const items: Array<{ entry: HouseholdEntry; date: string }> = [];
  for (const entry of filterEntries(entries, region)) {
    const date = occurrenceForMonth(entry, year, monthIndex);
    if (date) items.push({ entry, date });
  }
  return items.sort((a, b) => a.date.localeCompare(b.date) || a.entry.name.localeCompare(b.entry.name));
}

export function isCompleted(completions: HouseholdCompletion[], entryId: string, date: string) {
  return completions.some((item) => item.entryId === entryId && item.occurDate === date && item.completed);
}

export function formatMoney(amount: number, currency: "USD" | "KRW", compact = false) {
  if (currency === "KRW") {
    if (compact) {
      if (Math.abs(amount) >= 100000000) return `${Math.round(amount / 100000000)}억`;
      if (Math.abs(amount) >= 10000) return `${Math.round(amount / 10000)}만`;
      return `₩${Math.round(amount).toLocaleString("ko-KR")}`;
    }
    return `₩${Math.round(amount).toLocaleString("ko-KR")}`;
  }
  if (compact) {
    if (Math.abs(amount) >= 1000) return `$${Math.round(amount / 100) / 10}k`;
    return `$${Math.round(amount)}`;
  }
  return `$${amount.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

export function monthLabelKo(monthIndex: number) {
  return `${monthIndex + 1}월`;
}

export function summarizeMonth(
  entries: HouseholdEntry[],
  year: number,
  monthIndex: number,
  region: "US" | "KR",
  completions: HouseholdCompletion[]
) {
  const items = monthOccurrences(entries, year, monthIndex, region);
  let income = 0;
  let expense = 0;
  let paidExpense = 0;
  for (const item of items) {
    if (item.entry.kind === "income") income += item.entry.amount;
    else {
      expense += item.entry.amount;
      if (isCompleted(completions, item.entry.id, item.date)) paidExpense += item.entry.amount;
    }
  }
  return {
    income,
    expense,
    paidExpense,
    remainExpense: Math.max(0, expense - paidExpense),
    net: income - expense,
    paidPct: expense > 0 ? Math.min(100, Math.round((paidExpense / expense) * 100)) : 0,
  };
}

export function upcomingUnpaid(
  entries: HouseholdEntry[],
  completions: HouseholdCompletion[],
  region: HouseholdRegion,
  from = new Date(),
  days = 7
) {
  const result: Array<{ entry: HouseholdEntry; date: string }> = [];
  for (let i = 0; i < days; i += 1) {
    const date = new Date(from);
    date.setDate(from.getDate() + i);
    const key = toDateKey(date.getFullYear(), date.getMonth(), date.getDate());
    for (const entry of filterEntries(entries, region)) {
      if (entry.kind !== "expense") continue;
      const occ = occurrenceForMonth(entry, date.getFullYear(), date.getMonth());
      if (occ !== key) continue;
      if (isCompleted(completions, entry.id, key)) continue;
      result.push({ entry, date: key });
    }
  }
  return result;
}

export function projectedBalances(params: {
  entries: HouseholdEntry[];
  region: "US" | "KR";
  startBalance: number;
  safetyBuffer: number;
  days?: number;
}) {
  const days = params.days ?? 90;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  let balance = params.startBalance;
  const bars: Array<{ date: string; balance: number; isPay: boolean; below: boolean }> = [];
  let minBal = balance;
  let nextPay: { date: string; amount: number } | null = null;

  for (let i = 0; i < days; i += 1) {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    const key = toDateKey(date.getFullYear(), date.getMonth(), date.getDate());
    const occ = monthOccurrences(params.entries, date.getFullYear(), date.getMonth(), params.region).filter(
      (item) => item.date === key
    );
    let isPay = false;
    for (const item of occ) {
      if (item.entry.kind === "income") {
        balance += item.entry.amount;
        isPay = true;
        if (!nextPay) nextPay = { date: key, amount: item.entry.amount };
      } else balance -= item.entry.amount;
    }
    minBal = Math.min(minBal, balance);
    bars.push({
      date: key,
      balance,
      isPay,
      below: balance < params.safetyBuffer,
    });
  }

  const maxBal = Math.max(params.safetyBuffer, ...bars.map((b) => b.balance), 1);
  return {
    bars,
    minBal,
    nextPay,
    availNow: Math.max(0, params.startBalance - params.safetyBuffer),
    maxBal,
  };
}

export function entryColor(entry: HouseholdEntry) {
  return categoryMeta(entry.category).color;
}
