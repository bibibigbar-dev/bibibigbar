import type { HouseholdCurrency, HouseholdIncomeItemKind } from "./types";

export interface ParsedIncomeItem {
  kind: HouseholdIncomeItemKind;
  name: string;
  amount: number;
  ytdAmount: number | null;
}

export interface ParsedPaystub {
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
  note: string;
  items: ParsedIncomeItem[];
}

function aiConfig() {
  const apiKey = process.env.AI_API_KEY || "";
  const baseUrl = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.AI_MODEL || "gpt-4o-mini";
  return { apiKey, baseUrl, model };
}

function parseModelJson(raw: string) {
  const trimmed = raw.trim().replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/, "");
  return JSON.parse(trimmed) as unknown;
}

function readString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function readNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const cleaned = value.replace(/[$,\s]/g, "").replace(/\((.+)\)/, "-$1");
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : 0;
  }
  return 0;
}

function readDate(value: unknown) {
  const text = readString(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  return text;
}

function readKind(value: unknown): HouseholdIncomeItemKind {
  const text = readString(value).toLowerCase();
  if (text === "earning" || text === "deduction" || text === "contribution" || text === "other") return text;
  return "other";
}

function normalizeParsed(parsed: unknown): ParsedPaystub {
  if (!parsed || typeof parsed !== "object") throw new Error("Paystub analysis returned invalid data.");
  const record = parsed as Record<string, unknown>;
  const currency = readString(record.currency).toUpperCase() === "KRW" ? "KRW" : "USD";
  const region = readString(record.region).toUpperCase() === "KR" ? "KR" : "US";
  const itemsRaw = Array.isArray(record.items) ? record.items : [];
  const items = itemsRaw.flatMap((item, index) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    const name = readString(row.name).slice(0, 120);
    if (!name) return [];
    const ytd = row.ytdAmount == null || row.ytdAmount === "" ? null : readNumber(row.ytdAmount);
    return [{
      kind: readKind(row.kind),
      name,
      amount: readNumber(row.amount),
      ytdAmount: ytd,
      sortOrder: index,
    }];
  });

  return {
    employer: readString(record.employer).slice(0, 160),
    employeeName: readString(record.employeeName).slice(0, 120),
    payPeriodStart: readDate(record.payPeriodStart),
    payPeriodEnd: readDate(record.payPeriodEnd),
    payDate: readDate(record.payDate),
    checkNumber: readString(record.checkNumber).slice(0, 60),
    grossPay: readNumber(record.grossPay),
    netPay: readNumber(record.netPay),
    currency,
    region,
    note: readString(record.note).slice(0, 400),
    items: items.map(({ sortOrder: _sort, ...item }) => item),
  };
}

const systemPrompt = [
  "You extract structured data from US/KR paystubs.",
  "Return a JSON object only.",
  "Use ISO dates YYYY-MM-DD.",
  "Amounts are numbers. Negative values are deductions/withholdings.",
  "kind must be one of: earning, deduction, contribution, other.",
  "Include every earning and deduction line item you can read.",
  "currency is USD or KRW. region is US or KR.",
  "If a field is missing, use empty string, 0, null, or empty array.",
].join(" ");

export async function analyzePaystubFile(bytes: Uint8Array, mime: string): Promise<ParsedPaystub> {
  const { apiKey, baseUrl, model } = aiConfig();
  if (!apiKey) throw new Error("Set AI_API_KEY before analyzing paystubs.");

  const encoded = Buffer.from(bytes).toString("base64");
  const dataUrl = `data:${mime};base64,${encoded}`;
  const userContent: Array<Record<string, unknown>> = [
    {
      type: "text",
      text: [
        "Extract this paystub into JSON with keys:",
        "employer, employeeName, payPeriodStart, payPeriodEnd, payDate, checkNumber,",
        "grossPay, netPay, currency, region, note, items.",
        "items is an array of { kind, name, amount, ytdAmount }.",
        "Map Traditional 401(k) or similar retirement withholdings as contribution.",
        "Map tax/insurance withholdings as deduction.",
        "Map regular pay/bonus/overtime as earning.",
      ].join(" "),
    },
  ];

  if (mime.startsWith("image/")) {
    userContent.push({ type: "image_url", image_url: { url: dataUrl } });
  } else if (mime === "application/pdf") {
    // Many OpenAI-compatible vision endpoints accept PDF as a file/image_url data URL.
    userContent.push({ type: "image_url", image_url: { url: dataUrl } });
  } else {
    throw new Error("Unsupported paystub file type.");
  }

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 4096,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userContent },
      ],
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Paystub analysis failed (${response.status}): ${body.slice(0, 220)}`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = payload.choices?.[0]?.message?.content;
  if (!content) throw new Error("Paystub analysis returned an empty response.");

  try {
    return normalizeParsed(parseModelJson(content));
  } catch {
    throw new Error("Paystub analysis returned invalid JSON.");
  }
}
