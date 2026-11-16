import { countries } from "@/lib/travel/countries";

const countryAliases: Record<string, string[]> = {
  KOR: [
    "korea",
    "south korea",
    "republic of korea",
    "대한민국",
    "서울",
    "seoul",
    "incheon",
    "인천",
    "busan",
    "부산",
  ],
  USA: ["united states of america", "u.s.", "u.s.a.", "us", "usa"],
  GBR: ["uk", "u.k.", "great britain", "britain", "northern ireland"],
  CAN: ["quebec", "quebec city"],
};

/** Canonical English country names used on the travel map. */
export function travelCountryNames() {
  return countries.map((country) => country.name.en);
}

export function countryMatchKeys(code: string) {
  const country = countries.find((item) => item.code === code);
  if (!country) return [];
  return [
    country.code,
    country.name.en,
    country.name.ko,
    ...(countryAliases[code] || []),
  ].map((value) => value.trim().toLowerCase());
}

export function postMatchesCountry(destination: string, code: string) {
  const value = destination.trim().toLowerCase();
  if (!value) return false;
  return countryMatchKeys(code).includes(value);
}

const titleCountryRules: { pattern: RegExp; country: string }[] = [
  { pattern: /\b(?:South\s+)?Korea\b|\bSeoul\b|\bIncheon\b|\bBusan\b|\b대한민국\b|\b한국\b|\b부산\b/i, country: "Korea" },
  { pattern: /\bThailand\b/i, country: "Thailand" },
  { pattern: /\bJapan\b/i, country: "Japan" },
  { pattern: /\b(?:United Kingdom|\bUK\b|Northern Ireland|ETA Enforcement)\b/i, country: "United Kingdom" },
  { pattern: /\b(?:United States|\bU\.S\.\b|\bESTA\b|Global Entry|REAL ID|\bTSA\b)\b/i, country: "United States" },
  { pattern: /\bAustralia\b/i, country: "Australia" },
  { pattern: /\bTaiwan\b/i, country: "Taiwan" },
  { pattern: /\bSingapore\b/i, country: "Singapore" },
  { pattern: /\bFrance\b/i, country: "France" },
  { pattern: /\b(?:Canada|Quebec(?:\s+City)?)\b/i, country: "Canada" },
  { pattern: /\bNew Zealand\b/i, country: "New Zealand" },
  { pattern: /\bSwitzerland\b/i, country: "Switzerland" },
  { pattern: /\bRomania\b/i, country: "Romania" },
  { pattern: /\b(?:Italy|Naples|Salerno)\b/i, country: "Italy" },
  { pattern: /\b(?:South Africa|Cape Town)\b/i, country: "South Africa" },
  { pattern: /\b(?:Greece|Troy|Ithaca)\b/i, country: "Greece" },
  { pattern: /\b(?:Germany|Czechia|Czech Republic)\b/i, country: "Germany" },
  { pattern: /\b(?:Croatia|Dubrovnik)\b/i, country: "Croatia" },
];

export function inferCountryFromTitle(title: string) {
  for (const rule of titleCountryRules) {
    if (rule.pattern.test(title)) return rule.country;
  }
  return "";
}

export function resolvePostDestination(destination: string, title = "") {
  const normalized = normalizeCountryDestination(destination);
  if (normalized) return normalized;
  return inferCountryFromTitle(title);
}

export function normalizeCountryDestination(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();
  const matched = countries.find((country) => countryMatchKeys(country.code).includes(lower));
  return matched ? matched.name.en : trimmed.slice(0, 80);
}
