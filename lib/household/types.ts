export type HouseholdRegion = "US" | "KR" | "ALL";
export type HouseholdCurrency = "USD" | "KRW";
export type HouseholdKind = "income" | "expense";
export type HouseholdRepeat = "monthly" | "weekly" | "biweekly" | "once";
export type HouseholdTab = "calendar" | "list" | "income" | "cash" | "debt";
export type HouseholdIncomeItemKind = "earning" | "deduction" | "contribution" | "other";
export type HouseholdLoanPaymentType = "principal" | "interest" | "combined";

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
  loanPaymentType: HouseholdLoanPaymentType | null;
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

export interface HouseholdIncomeItem {
  id: string;
  documentId: string;
  kind: HouseholdIncomeItemKind;
  name: string;
  amount: number;
  ytdAmount: number | null;
  sortOrder: number;
  createdAt: string;
}

export interface HouseholdIncomeDocument {
  id: string;
  employer: string;
  employeeName: string;
  payPeriodStart: string | null;
  payPeriodEnd: string | null;
  payDate: string | null;
  checkNumber: string;
  grossPay: number;
  netPay: number;
  currency: HouseholdCurrency;
  region: "US" | "KR";
  fileName: string;
  fileMime: string;
  filePath: string;
  note: string;
  items: HouseholdIncomeItem[];
  createdAt: string;
  updatedAt: string;
}

export interface HouseholdSnapshot {
  ready: boolean;
  settings: HouseholdSettings;
  accounts: HouseholdAccount[];
  entries: HouseholdEntry[];
  completions: HouseholdCompletion[];
  debtPayments: HouseholdDebtPayment[];
  incomeDocuments: HouseholdIncomeDocument[];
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
  loanPaymentType?: HouseholdLoanPaymentType | null;
}
