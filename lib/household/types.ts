export type HouseholdRegion = "US" | "KR" | "ALL";
export type HouseholdCurrency = "USD" | "KRW";
export type HouseholdKind = "income" | "expense";
export type HouseholdRepeat = "monthly" | "weekly" | "biweekly" | "once";
export type HouseholdTab = "calendar" | "list" | "cash" | "debt";

export interface HouseholdEntry {
  id: string;
  name: string;
  amount: number;
  currency: HouseholdCurrency;
  region: "US" | "KR";
  kind: HouseholdKind;
  category: string;
  dayOfMonth: number;
  repeatRule: HouseholdRepeat;
  onceDate: string | null;
  dayOfWeek: number | null;
  startDate: string | null;
  endDate: string | null;
  note: string;
  debtBalance: number | null;
  debtRate: number | null;
  creditLimit: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HouseholdCompletion {
  id: string;
  entryId: string;
  occurDate: string;
  completed: boolean;
}

export interface HouseholdAccount {
  id: string;
  region: "US" | "KR";
  cashBalance: number;
  safetyBuffer: number;
  updatedAt: string;
}

export interface HouseholdDebtPayment {
  id: string;
  entryId: string;
  paidOn: string;
  amount: number;
  interest: number;
  note: string;
  createdAt: string;
}

export interface HouseholdSettings {
  id: string;
  fxUsdKrw: number;
  updatedAt: string;
}

export interface HouseholdSnapshot {
  ready: boolean;
  settings: HouseholdSettings;
  accounts: HouseholdAccount[];
  entries: HouseholdEntry[];
  completions: HouseholdCompletion[];
  debtPayments: HouseholdDebtPayment[];
  setupSql?: string;
}

export interface HouseholdEntryInput {
  id?: string;
  name: string;
  amount: number;
  region: "US" | "KR";
  kind: HouseholdKind;
  category: string;
  dayOfMonth: number;
  repeatRule: HouseholdRepeat;
  onceDate?: string | null;
  dayOfWeek?: number | null;
  startDate?: string | null;
  endDate?: string | null;
  note?: string;
  debtBalance?: number | null;
  debtRate?: number | null;
  creditLimit?: number | null;
}
