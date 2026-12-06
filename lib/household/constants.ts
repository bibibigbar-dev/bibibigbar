export const HOUSEHOLD_CATEGORIES = [
  { id: "income", label: "수입", kind: "income" as const, color: "#1532B8" },
  { id: "housing", label: "주거", kind: "expense" as const, color: "#1D3FE0" },
  { id: "utilities", label: "공과금", kind: "expense" as const, color: "#97A6F0" },
  { id: "food", label: "식비", kind: "expense" as const, color: "#FFD43B" },
  { id: "transport", label: "교통", kind: "expense" as const, color: "#4A4741" },
  { id: "insurance", label: "보험", kind: "expense" as const, color: "#6E6A62" },
  { id: "subscription", label: "구독", kind: "expense" as const, color: "#0B0B0F" },
  { id: "loan", label: "대출", kind: "expense" as const, color: "#C2410C" },
  { id: "card", label: "카드", kind: "expense" as const, color: "#EA580C" },
  { id: "other", label: "기타", kind: "expense" as const, color: "#A09B91" },
];

export function categoryMeta(id: string) {
  return HOUSEHOLD_CATEGORIES.find((item) => item.id === id) || HOUSEHOLD_CATEGORIES[HOUSEHOLD_CATEGORIES.length - 1];
}

export const REGION_DOT = {
  US: "#1D3FE0",
  KR: "#FFD43B",
  ALL: "#0B0B0F",
} as const;

export const REGION_BG = {
  US: "#E7EAFB",
  KR: "#FFF4C2",
} as const;

export const DAYS_OF_WEEK = [
  { value: 0, label: "일요일", short: "일" },
  { value: 1, label: "월요일", short: "월" },
  { value: 2, label: "화요일", short: "화" },
  { value: 3, label: "수요일", short: "수" },
  { value: 4, label: "목요일", short: "목" },
  { value: 5, label: "금요일", short: "금" },
  { value: 6, label: "토요일", short: "토" },
];

export const LOAN_PAYMENT_TYPES = [
  { id: "principal" as const, labelKey: "loanPrincipal" as const },
  { id: "interest" as const, labelKey: "loanInterest" as const },
  { id: "combined" as const, labelKey: "loanCombined" as const },
];
