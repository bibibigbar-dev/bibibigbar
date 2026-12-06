"use client";

import React, { useMemo, useState, useTransition, type Dispatch, type SetStateAction } from "react";
import {
  addDebtPaymentAction,
  deleteDebtPaymentAction,
  deleteHouseholdEntryAction,
  saveHouseholdEntryAction,
  toggleHouseholdCompletionAction,
  updateHouseholdAccountAction,
} from "@/lib/actions/household";
import { IncomeView } from "@/components/household/income-view";
import {
  DAYS_OF_WEEK,
  HOUSEHOLD_CATEGORIES,
  LOAN_PAYMENT_TYPES,
  REGION_BG,
  REGION_DOT,
  categoryMeta,
} from "@/lib/household/constants";
import {
  daysInMonth,
  entryColor,
  filterEntries,
  formatMoney,
  isCompleted,
  monthLabelKo,
  monthOccurrences,
  projectedBalances,
  summarizeMonth,
  toDateKey,
  upcomingUnpaid,
} from "@/lib/household/logic";
import type { Locale } from "@/lib/locale";
import { getSiteCopy } from "@/lib/site-copy";
import type {
  HouseholdEntry,
  HouseholdEntryInput,
  HouseholdLoanPaymentType,
  HouseholdRegion,
  HouseholdSnapshot,
  HouseholdTab,
} from "@/lib/household/types";

interface HouseholdAppProps {
  initial: HouseholdSnapshot;
  locale: Locale;
}

interface FormState {
  id?: string;
  name: string;
  amount: string;
  region: "US" | "KR";
  kind: "income" | "expense";
  category: string;
  dayOfMonth: string;
  repeatRule: "monthly" | "weekly" | "biweekly" | "once";
  dayOfWeek: string;
  startDate: string;
  endDate: string;
  note: string;
  debtBalance: string;
  debtRate: string;
  creditLimit: string;
  loanPaymentType: HouseholdLoanPaymentType;
}

const emptyForm = (): FormState => ({
  name: "",
  amount: "",
  region: "US",
  kind: "expense",
  category: "other",
  dayOfMonth: "",
  repeatRule: "monthly",
  dayOfWeek: "0",
  startDate: "",
  endDate: "",
  note: "",
  debtBalance: "",
  debtRate: "",
  creditLimit: "",
  loanPaymentType: "combined",
});

export function HouseholdApp({ initial, locale }: HouseholdAppProps) {
  const t = getSiteCopy(locale).household;
  const TABS: Array<{ id: HouseholdTab; label: string }> = [
    { id: "calendar", label: t.tabs.calendar },
    { id: "list", label: t.tabs.list },
    { id: "income", label: t.tabs.income },
    { id: "cash", label: t.tabs.cash },
    { id: "debt", label: t.tabs.debt },
  ];
  const [snapshot, setSnapshot] = useState(initial);
  const [tab, setTab] = useState<HouseholdTab>("calendar");
  const [region, setRegion] = useState<HouseholdRegion>("ALL");
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), monthIndex: now.getMonth() };
  });
  const [selectedDate, setSelectedDate] = useState(() => {
    const now = new Date();
    return toDateKey(now.getFullYear(), now.getMonth(), now.getDate());
  });
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [debtId, setDebtId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  const todayKey = toDateKey(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
  const fx = snapshot.settings.fxUsdKrw;

  const monthItems = useMemo(
    () => monthOccurrences(snapshot.entries, cursor.year, cursor.monthIndex, region),
    [snapshot.entries, cursor, region]
  );

  const selectedItems = useMemo(
    () => monthItems.filter((item) => item.date === selectedDate),
    [monthItems, selectedDate]
  );

  const upcoming = useMemo(
    () => upcomingUnpaid(snapshot.entries, snapshot.completions, region),
    [snapshot.entries, snapshot.completions, region]
  );

  const weeks = useMemo(() => buildWeeks(cursor.year, cursor.monthIndex), [cursor]);

  async function reload() {
    const next = await fetch("/api/admin/household", { cache: "no-store" }).then((r) => r.json());
    setSnapshot(next);
  }

  function openCreate(defaults?: Partial<FormState>) {
    const next = { ...emptyForm(), ...defaults };
    if (next.category === "income" || next.kind === "income") {
      next.category = "income";
      next.kind = "income";
    } else {
      next.kind = "expense";
      if (next.category === "income") next.category = "other";
    }
    setForm(next);
    setFormOpen(true);
  }

  function openEdit(entry: HouseholdEntry) {
    setForm({
      id: entry.id,
      name: entry.name,
      amount: String(entry.amount),
      region: entry.region,
      kind: entry.kind,
      category: entry.category,
      dayOfMonth: String(entry.dayOfMonth),
      repeatRule: entry.repeatRule,
      dayOfWeek: entry.dayOfWeek == null ? "0" : String(entry.dayOfWeek),
      startDate: entry.startDate || "",
      endDate: entry.endDate || "",
      note: entry.note,
      debtBalance: entry.debtBalance == null ? "" : String(entry.debtBalance),
      debtRate: entry.debtRate == null ? "" : String(entry.debtRate),
      creditLimit: entry.creditLimit == null ? "" : String(entry.creditLimit),
      loanPaymentType: entry.loanPaymentType || "combined",
    });
    setFormOpen(true);
  }

  function submitForm() {
    setError("");
    const amount = Number(form.amount.replace(/,/g, ""));
    const isDebtCategory = form.category === "loan" || form.category === "card";
    const payload: HouseholdEntryInput = {
      id: form.id,
      name: form.name,
      amount: isNaN(amount) ? 0 : amount,
      region: form.region,
      kind: form.category === "income" ? "income" : "expense",
      category: form.category,
      dayOfMonth: Math.min(31, Math.max(1, Number(form.dayOfMonth) || 1)),
      repeatRule: form.repeatRule,
      dayOfWeek: (form.repeatRule === "weekly" || form.repeatRule === "biweekly") ? Number(form.dayOfWeek) : null,
      startDate: isDebtCategory ? null : form.startDate || null,
      endDate: isDebtCategory ? null : form.endDate || null,
      note: form.note,
      debtBalance: form.category === "loan" && form.debtBalance ? Number(form.debtBalance) : null,
      debtRate: form.category === "loan" && form.debtRate ? Number(form.debtRate) : null,
      creditLimit: form.category === "card" && form.creditLimit ? Number(form.creditLimit) : null,
      loanPaymentType:
        form.category === "loan" && form.region === "KR" ? form.loanPaymentType : null,
    };
    startTransition(async () => {
      try {
        await saveHouseholdEntryAction(payload);
        await reload();
        setFormOpen(false);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Save failed");
      }
    });
  }

  if (!snapshot.ready) {
    return (
      <div className="household-shell">
        <SetupPanel sql={snapshot.setupSql || ""} t={t} />
      </div>
    );
  }

  return (
    <div className="household-shell">
      <link
        rel="stylesheet"
        href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@1.3.9/dist/web/variable/pretendardvariable.css"
      />
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600;700&display=swap"
      />

      <div className="household-topnav">
        <nav>
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={tab === item.id ? "is-active" : ""}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="household-fx">1 USD = {fx.toLocaleString("en-US")} KRW</div>
      </div>

      {error ? <p className="household-error">{error}</p> : null}

      {tab === "calendar" ? (
        <CalendarView
          cursor={cursor}
          setCursor={setCursor}
          region={region}
          setRegion={setRegion}
          weeks={weeks}
          monthItems={monthItems}
          selectedDate={selectedDate}
          setSelectedDate={setSelectedDate}
          selectedItems={selectedItems}
          upcoming={upcoming}
          snapshot={snapshot}
          todayKey={todayKey}
          pending={pending}
          t={t}
          onAdd={() => openCreate()}
          onToggle={(entryId, date, completed) =>
            startTransition(async () => {
              await toggleHouseholdCompletionAction(entryId, date, completed);
              await reload();
            })
          }
        />
      ) : null}

      {tab === "list" ? (
        <ListView
          region={region}
          setRegion={setRegion}
          snapshot={snapshot}
          cursor={cursor}
          t={t}
          onAdd={() => openCreate()}
          onEdit={openEdit}
          onDelete={(id) =>
            startTransition(async () => {
              await deleteHouseholdEntryAction(id);
              await reload();
            })
          }
        />
      ) : null}

      {tab === "income" ? (
        <IncomeView
          snapshot={snapshot}
          region={region}
          t={t}
          pending={pending}
          onReload={reload}
          onAddIncome={() => openCreate({ category: "income", kind: "income" })}
          onEditIncome={openEdit}
          onDeleteIncome={(id) =>
            startTransition(async () => {
              await deleteHouseholdEntryAction(id);
              await reload();
            })
          }
          RegionToggle={<RegionToggle region={region} setRegion={setRegion} t={t} />}
        />
      ) : null}

      {tab === "cash" ? (
        <CashView
          region={region}
          setRegion={setRegion}
          snapshot={snapshot}
          pending={pending}
          t={t}
          onSave={(reg, cash, buffer) =>
            startTransition(async () => {
              await updateHouseholdAccountAction(reg, cash, buffer);
              await reload();
            })
          }
        />
      ) : null}

      {tab === "debt" ? (
        <DebtView
          region={region}
          setRegion={setRegion}
          snapshot={snapshot}
          debtId={debtId}
          setDebtId={setDebtId}
          pending={pending}
          t={t}
          onAddPayment={(payload) =>
            startTransition(async () => {
              await addDebtPaymentAction(payload);
              await reload();
            })
          }
          onDeletePayment={(id) =>
            startTransition(async () => {
              await deleteDebtPaymentAction(id);
              await reload();
            })
          }
        />
      ) : null}

      {formOpen ? (
        <EntryModal
          form={form}
          setForm={setForm}
          pending={pending}
          t={t}
          onClose={() => setFormOpen(false)}
          onSubmit={submitForm}
          onDelete={
            form.id
              ? () =>
                  startTransition(async () => {
                    await deleteHouseholdEntryAction(form.id!);
                    await reload();
                    setFormOpen(false);
                  })
              : undefined
          }
        />
      ) : null}
    </div>
  );
}

function SetupPanel({ sql, t }: { sql: string; t: ReturnType<typeof getSiteCopy>["household"] }) {
  return (
    <div className="household-setup">
      <h2>{t.setupTitle}</h2>
      <p>
        {t.setupDescription}
        {" "}{t.setupProject} <code>obpgjzrltdwvhyynafkx</code>
      </p>
      <textarea readOnly value={sql} rows={18} />
      <button
        type="button"
        onClick={() => navigator.clipboard.writeText(sql)}
        className="household-btn-primary"
      >
        {t.setupCopy}
      </button>
    </div>
  );
}

function RegionToggle({
  region,
  setRegion,
  t,
}: {
  region: HouseholdRegion;
  setRegion: (value: HouseholdRegion) => void;
  t: ReturnType<typeof getSiteCopy>["household"];
}) {
  const options: Array<{ id: HouseholdRegion; label: string }> = [
    { id: "ALL", label: t.regions.all },
    { id: "US", label: t.regions.us },
    { id: "KR", label: t.regions.kr },
  ];
  return (
    <div className="household-seg">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={region === option.id ? "is-active" : ""}
          onClick={() => setRegion(option.id)}
        >
          <span className="dot" style={{ background: REGION_DOT[option.id] }} />
          {option.label}
        </button>
      ))}
    </div>
  );
}

function CalendarView(props: {
  cursor: { year: number; monthIndex: number };
  setCursor: Dispatch<SetStateAction<{ year: number; monthIndex: number }>>;
  region: HouseholdRegion;
  setRegion: (value: HouseholdRegion) => void;
  weeks: Array<Array<{ day: number; inMonth: boolean; date: string }>>;
  monthItems: Array<{ entry: HouseholdEntry; date: string }>;
  selectedDate: string;
  setSelectedDate: (value: string) => void;
  selectedItems: Array<{ entry: HouseholdEntry; date: string }>;
  upcoming: Array<{ entry: HouseholdEntry; date: string }>;
  snapshot: HouseholdSnapshot;
  todayKey: string;
  pending: boolean;
  t: ReturnType<typeof getSiteCopy>["household"];
  onAdd: () => void;
  onToggle: (entryId: string, date: string, completed: boolean) => void;
}) {
  const summaries = (["US", "KR"] as const)
    .filter((region) => props.region === "ALL" || props.region === region)
    .map((region) => {
      const summary = summarizeMonth(
        props.snapshot.entries,
        props.cursor.year,
        props.cursor.monthIndex,
        region,
        props.snapshot.completions
      );
      return { region, summary };
    });

  function shift(delta: number) {
    props.setCursor((current) => {
      const date = new Date(current.year, current.monthIndex + delta, 1);
      return { year: date.getFullYear(), monthIndex: date.getMonth() };
    });
  }

  return (
    <div className="household-layout">
      <main className="household-main">
        <header className="household-header" style={{ flexWrap: "wrap", alignItems: "center" }}>
          <div className="household-month-nav" style={{ flex: "1 1 auto", justifyContent: "center", order: 1 }}>
            <button type="button" onClick={() => shift(-1)}>
              ‹
            </button>
            <div style={{ display: "flex", alignItems: "baseline", gap: "8px" }}>
              <span className="title">{props.cursor.year}년</span>
              <span className="title">{monthLabelKo(props.cursor.monthIndex)}</span>
            </div>
            <button type="button" onClick={() => shift(1)}>
              ›
            </button>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                props.setCursor({ year: now.getFullYear(), monthIndex: now.getMonth() });
                props.setSelectedDate(props.todayKey);
              }}
            >
              {props.t.actions.today}
            </button>
          </div>
          <div style={{ order: 2, marginLeft: "auto" }}>
            <button type="button" className="household-btn-primary" onClick={props.onAdd}>
              +
            </button>
          </div>
          <div style={{ order: 3, flexBasis: "100%", display: "flex", justifyContent: "flex-end", marginTop: "12px", gap: "10px" }}>
            <LegendHelp />
            <RegionToggle region={props.region} setRegion={props.setRegion} t={props.t} />
          </div>
        </header>

        <section className="household-cal">
          <div className="household-dow">
            {["일", "월", "화", "수", "목", "금", "토"].map((label, index) => (
              <div key={label} style={{ color: index === 0 ? "#C2410C" : "#6E6A62" }}>
                {label}
              </div>
            ))}
          </div>
          {props.weeks.map((week, wi) => (
            <div key={wi} className="household-week">
              {week.map((cell) => {
                const chips = props.monthItems.filter((item) => item.date === cell.date).slice(0, 3);
                const more = props.monthItems.filter((item) => item.date === cell.date).length - chips.length;
                const us = chips.some((c) => c.entry.region === "US");
                const kr = chips.some((c) => c.entry.region === "KR");
                const selected = props.selectedDate === cell.date;
                const isToday = props.todayKey === cell.date;
                return (
                  <button
                    type="button"
                    key={cell.date}
                    className={`household-day ${selected ? "is-selected" : ""} ${cell.inMonth ? "" : "is-out"}`}
                    onClick={() => props.setSelectedDate(cell.date)}
                  >
                    <div className="household-day-top">
                      <span className={`num ${isToday ? "is-today" : ""}`}>{cell.day}</span>
                      {us || kr ? (
                        <span className="flag" style={{ background: us && kr ? "#E7EAFB" : us ? REGION_BG.US : REGION_BG.KR }}>
                          {us && kr ? "US·KR" : us ? "US" : "KR"}
                        </span>
                      ) : null}
                    </div>
                    {chips.map(({ entry }) => {
                      const color = entryColor(entry);
                      return (
                        <div
                          key={entry.id}
                          className="chip"
                          style={{ background: `${color}18`, borderColor: color, color }}
                        >
                          <span className="swatch" style={{ background: color }} />
                          <span className="name">{entry.name}</span>
                          <span className="amt">{formatMoney(entry.amount, entry.currency, true)}</span>
                        </div>
                      );
                    })}
                    {more > 0 ? <span className="more">+{more}</span> : null}
                  </button>
                );
              })}
            </div>
          ))}
        </section>
      </main>

      <aside className="household-aside">
        <div className="block">
          <div className="block-title">
            {monthLabelKo(props.cursor.monthIndex)} 요약
          </div>
          {summaries.map(({ region, summary }) => (
            <div key={region} className="summary-card">
              <div className="summary-head">
                <span>
                  <i style={{ background: REGION_DOT[region] }} />
                  {region === "US" ? "미국" : "한국"}
                </span>
                <span className="mono muted">{region === "US" ? "USD" : "KRW"}</span>
              </div>
              <div className="summary-grid">
                <div>
                  수입
                  <strong style={{ color: "#1532B8" }}>
                    {formatMoney(summary.income, region === "US" ? "USD" : "KRW")}
                  </strong>
                </div>
                <div>
                  지출 예정
                  <strong>{formatMoney(summary.expense, region === "US" ? "USD" : "KRW")}</strong>
                </div>
              </div>
              <div className="bar">
                <div style={{ width: `${summary.paidPct}%`, background: REGION_DOT[region] }} />
              </div>
              <div className="summary-foot muted">
                <span>결제 {summary.paidPct}%</span>
                <span>남은 지출 {formatMoney(summary.remainExpense, region === "US" ? "USD" : "KRW")}</span>
              </div>
              <div className="summary-net">
                <span>남는 돈</span>
                <strong style={{ color: summary.net >= 0 ? "#1532B8" : "#C2410C" }}>
                  {formatMoney(summary.net, region === "US" ? "USD" : "KRW")}
                </strong>
              </div>
            </div>
          ))}
        </div>

        <div className="block">
          <div className="block-head">
            <div className="block-title-lg">{formatSelectedDate(props.selectedDate)}</div>
            <span className="muted">{selectedLabel(props.selectedItems.length)}</span>
          </div>
          {props.selectedItems.length === 0 ? (
            <div className="empty">예정된 항목이 없습니다.</div>
          ) : (
            props.selectedItems.map(({ entry, date }) => {
              const done = isCompleted(props.snapshot.completions, entry.id, date);
              return (
                <div key={`${entry.id}-${date}`} className="sel-item">
                  <button
                    type="button"
                    className={`check ${done ? "is-on" : ""}`}
                    disabled={props.pending}
                    onClick={() => props.onToggle(entry.id, date, !done)}
                  >
                    {done ? "✓" : ""}
                  </button>
                  <div className="meta">
                    <strong style={{ textDecoration: done ? "line-through" : "none", color: done ? "#A09B91" : "#0B0B0F" }}>
                      {entry.name}
                    </strong>
                    <span>
                      <i style={{ background: entryColor(entry) }} />
                      {categoryMeta(entry.category).label} · {entry.region}
                    </span>
                  </div>
                  <span style={{ color: entry.kind === "income" ? "#1532B8" : "#0B0B0F", fontWeight: 700 }}>
                    {formatMoney(entry.amount, entry.currency)}
                  </span>
                </div>
              );
            })
          )}
        </div>

        <div className="block">
          <div className="block-title">다가오는 7일 · 미결제</div>
          {props.upcoming.length === 0 ? (
            <div className="empty">예정된 항목이 없습니다.</div>
          ) : (
            props.upcoming.map(({ entry, date }) => (
              <button
                type="button"
                key={`${entry.id}-${date}`}
                className="upcoming-row"
                onClick={() => props.setSelectedDate(date)}
              >
                <span className="mono muted">{date.slice(5)}</span>
                <span>
                  <i style={{ background: entryColor(entry) }} />
                  {entry.name}
                </span>
                <strong>{formatMoney(entry.amount, entry.currency)}</strong>
              </button>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}

function ListView(props: {
  region: HouseholdRegion;
  setRegion: (value: HouseholdRegion) => void;
  snapshot: HouseholdSnapshot;
  cursor: { year: number; monthIndex: number };
  t: ReturnType<typeof getSiteCopy>["household"];
  onAdd: () => void;
  onEdit: (entry: HouseholdEntry) => void;
  onDelete: (id: string) => void;
}) {
  const entries = filterEntries(props.snapshot.entries, props.region).filter(
    (entry) => entry.kind !== "income" && entry.category !== "income"
  );
  const zones = (["US", "KR"] as const)
    .filter((region) => props.region === "ALL" || props.region === region)
    .map((region) => {
      const regionEntries = entries.filter((entry) => entry.region === region);
      const groups = HOUSEHOLD_CATEGORIES.filter((cat) => cat.id !== "income")
        .map((cat) => {
          const rows = regionEntries.filter((entry) => entry.category === cat.id);
          const total = rows.reduce((sum, row) => sum + (row.kind === "income" ? row.amount : -row.amount), 0);
          return { ...cat, rows, total };
        })
        .filter((group) => group.rows.length > 0 || group.id === "housing");
      const total = regionEntries.reduce((sum, row) => sum + (row.kind === "income" ? row.amount : -row.amount), 0);
      return { region, groups, total, count: regionEntries.length };
    });

  return (
    <div className="household-panel">
      <header className="household-header" style={{ justifyContent: "flex-end" }}>
        <div className="household-header-actions">
          <RegionToggle region={props.region} setRegion={props.setRegion} t={props.t} />
          <button type="button" className="household-btn-primary" onClick={props.onAdd}>
            +
          </button>
        </div>
      </header>

      {zones.map((zone) => (
        <div key={zone.region} className="list-zone">
          <div className="list-zone-head" style={{ borderColor: REGION_DOT[zone.region] }}>
            <strong>{zone.region === "US" ? "미국" : "한국"}</strong>
            <span className="muted">{zone.count}개</span>
            <span className="total" style={{ color: REGION_DOT[zone.region] }}>
              {formatMoney(zone.total, zone.region === "US" ? "USD" : "KRW")}
            </span>
          </div>
          <div className="list-grid">
            {zone.groups.map((group) => (
              <section key={group.id} className="list-card">
                <div className="list-card-head">
                  <span className="swatch" style={{ background: group.color }} />
                  <strong>{group.label}</strong>
                  <span className="muted">{group.rows.length}</span>
                  <span className="ml-auto">{formatMoney(Math.abs(group.total), zone.region === "US" ? "USD" : "KRW")}</span>
                </div>
                {group.rows.length === 0 ? <div className="empty">등록된 항목이 없습니다.</div> : null}
                {group.rows.map((row) => (
                  <div key={row.id} className="list-row">
                    <div>
                      <strong>{row.dayOfMonth}{props.t.dayLabel}</strong>
                      <span className="muted">{row.repeatRule === "monthly" ? props.t.listRepeat.monthly : props.t.listRepeat.once}</span>
                    </div>
                    <div>
                      <div className="name-line">
                        <span className="badge" style={{ background: REGION_BG[row.region] }}>
                          {row.region}
                        </span>
                        <strong>{row.name}</strong>
                      </div>
                      <span className="muted">{row.note || categoryMeta(row.category).label}</span>
                    </div>
                    <strong style={{ color: row.kind === "income" ? "#1532B8" : "#0B0B0F" }}>
                      {formatMoney(row.amount, row.currency)}
                    </strong>
                    <div className="row-actions">
                      <button type="button" onClick={() => props.onEdit(row)}>
                        {props.t.listActions.edit}
                      </button>
                      <button type="button" onClick={() => props.onDelete(row.id)}>
                        {props.t.listActions.delete}
                      </button>
                    </div>
                  </div>
                ))}
              </section>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function CashView(props: {
  region: HouseholdRegion;
  setRegion: (value: HouseholdRegion) => void;
  snapshot: HouseholdSnapshot;
  pending: boolean;
  t: ReturnType<typeof getSiteCopy>["household"];
  onSave: (region: "US" | "KR", cash: number, buffer: number) => void;
}) {
  const regions = (["US", "KR"] as const).filter((item) => props.region === "ALL" || props.region === item);
  return (
    <div className="household-panel">
      <header className="household-header" style={{ justifyContent: "flex-end" }}>
        <RegionToggle region={props.region} setRegion={props.setRegion} t={props.t} />
      </header>
      {regions.map((region) => {
        const account = props.snapshot.accounts.find((item) => item.region === region) || {
          id: region,
          region,
          cashBalance: 0,
          safetyBuffer: 0,
          updatedAt: "",
        };
        const projection = projectedBalances({
          entries: props.snapshot.entries,
          region,
          startBalance: account.cashBalance,
          safetyBuffer: account.safetyBuffer,
        });
        return (
          <CashPanel
            key={region}
            region={region}
            cash={account.cashBalance}
            buffer={account.safetyBuffer}
            projection={projection}
            pending={props.pending}
            onSave={props.onSave}
          />
        );
      })}
    </div>
  );
}

function CashPanel(props: {
  region: "US" | "KR";
  cash: number;
  buffer: number;
  projection: ReturnType<typeof projectedBalances>;
  pending: boolean;
  onSave: (region: "US" | "KR", cash: number, buffer: number) => void;
}) {
  const [cash, setCash] = useState(String(props.cash));
  const [buffer, setBuffer] = useState(String(props.buffer));
  const currency = props.region === "US" ? "USD" : "KRW";
  const max = props.projection.maxBal || 1;

  return (
    <section className="cash-card">
      <div className="cash-head">
        <span className="dot" style={{ background: REGION_DOT[props.region] }} />
        <strong>{props.region === "US" ? "미국" : "한국"}</strong>
        <span className="mono muted">{currency}</span>
      </div>
      <div className="cash-inputs">
        <label>
          현재 통장 잔고
          <div>
            <span>{currency === "USD" ? "$" : "₩"}</span>
            <input value={cash} onChange={(e) => setCash(e.target.value)} inputMode="numeric" />
          </div>
        </label>
        <label>
          항상 남겨둘 안전 자금
          <div>
            <span>{currency === "USD" ? "$" : "₩"}</span>
            <input value={buffer} onChange={(e) => setBuffer(e.target.value)} inputMode="numeric" />
          </div>
        </label>
        <div className="cash-stat primary">
          <span>지금 추가로 갚을 수 있는 돈</span>
          <strong>{formatMoney(props.projection.availNow, currency)}</strong>
        </div>
        <div className="cash-stat">
          <span>90일 중 최저 잔고</span>
          <strong>{formatMoney(props.projection.minBal, currency)}</strong>
        </div>
        <button
          type="button"
          className="household-btn-primary"
          disabled={props.pending}
          onClick={() => props.onSave(props.region, Number(cash) || 0, Number(buffer) || 0)}
        >
          잔고 저장
        </button>
      </div>
      <div className="cash-chart">
        {props.projection.bars.map((bar) => (
          <div
            key={bar.date}
            title={`${bar.date}: ${formatMoney(bar.balance, currency)}`}
            style={{
              height: `${Math.max(4, (Math.max(0, bar.balance) / max) * 100)}%`,
              background: bar.below ? "#FFD43B" : bar.isPay ? "#1D3FE0" : "#97A6F0",
            }}
          />
        ))}
      </div>
    </section>
  );
}

function DebtView(props: {
  region: HouseholdRegion;
  setRegion: (value: HouseholdRegion) => void;
  snapshot: HouseholdSnapshot;
  debtId: string | null;
  setDebtId: (value: string | null) => void;
  pending: boolean;
  t: ReturnType<typeof getSiteCopy>["household"];
  onAddPayment: (input: { entryId: string; paidOn: string; amount: number; interest?: number; note?: string }) => void;
  onDeletePayment: (id: string) => void;
}) {
  const debts = filterEntries(props.snapshot.entries, props.region).filter(
    (entry) => entry.category === "loan" || entry.category === "card"
  );
  const active = debts.find((item) => item.id === props.debtId) || debts[0] || null;
  const payments = active
    ? props.snapshot.debtPayments.filter((item) => item.entryId === active.id)
    : [];
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [paidOn, setPaidOn] = useState(toDateKey(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()));

  return (
    <div className="household-panel">
      <header className="household-header" style={{ justifyContent: "flex-end" }}>
        <RegionToggle region={props.region} setRegion={props.setRegion} t={props.t} />
      </header>
      <div className="debt-layout">
        <div className="debt-list">
          {debts.length === 0 ? <div className="empty">대출/카드 항목이 없습니다. 전체 항목에서 추가하세요.</div> : null}
          {debts.map((debt) => (
            <button
              type="button"
              key={debt.id}
              className={`debt-item ${active?.id === debt.id ? "is-active" : ""}`}
              onClick={() => props.setDebtId(debt.id)}
            >
              <div className="name-line">
                <span className="badge" style={{ background: REGION_BG[debt.region] }}>
                  {debt.region}
                </span>
                <strong>{debt.name}</strong>
                <span>{formatMoney(debt.debtBalance || debt.amount, debt.currency)}</span>
              </div>
            </button>
          ))}
        </div>
        {active ? (
          <section className="debt-detail">
            <div className="debt-detail-head">
              <div>
                <div className="muted">
                  {active.region} · {active.category === "loan" ? "대출" : "카드"}
                  {active.debtRate != null ? ` · 연 ${active.debtRate}%` : ""}
                  {active.region === "KR" && active.loanPaymentType
                    ? ` · ${
                        active.loanPaymentType === "principal"
                          ? props.t.form.loanPrincipal
                          : active.loanPaymentType === "interest"
                            ? props.t.form.loanInterest
                            : props.t.form.loanCombined
                      }`
                    : ""}
                </div>
                <h3>{active.name}</h3>
              </div>
              <div>
                <div className="muted">남은 원금</div>
                <strong>{formatMoney(active.debtBalance || 0, active.currency)}</strong>
              </div>
            </div>
            <div className="debt-form">
              <label>
                날짜
                <input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
              </label>
              <label>
                금액
                <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" />
              </label>
              <label>
                메모
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="예: 보너스로 추가 상환" />
              </label>
              <button
                type="button"
                className="household-btn-primary"
                disabled={props.pending}
                onClick={() => {
                  props.onAddPayment({
                    entryId: active.id,
                    paidOn,
                    amount: Number(amount) || 0,
                    note,
                  });
                  setAmount("");
                  setNote("");
                }}
              >
                기록 추가
              </button>
            </div>
            <div className="debt-rows">
              {payments.map((payment) => (
                <div key={payment.id} className="debt-row">
                  <span className="mono">{payment.paidOn}</span>
                  <strong>{formatMoney(payment.amount, active.currency)}</strong>
                  <span className="muted">{payment.note || "—"}</span>
                  <button type="button" onClick={() => props.onDeletePayment(payment.id)}>
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}

function EntryModal(props: {
  form: FormState;
  setForm: Dispatch<SetStateAction<FormState>>;
  pending: boolean;
  t: ReturnType<typeof getSiteCopy>["household"];
  onClose: () => void;
  onSubmit: () => void;
  onDelete?: () => void;
}) {
  const currency = props.form.region === "KR" ? "KRW" : "USD";
  const isIncome = props.form.category === "income" || props.form.kind === "income";
  const isDebtCategory = props.form.category === "loan" || props.form.category === "card";
  const expenseCategories = HOUSEHOLD_CATEGORIES.filter((cat) => cat.id !== "income");
  const title = isIncome
    ? props.form.id
      ? props.t.form.editIncomeTitle
      : props.t.form.addIncomeTitle
    : props.form.id
      ? props.t.form.editTitle
      : props.t.form.addTitle;

  return (
    <div className="household-modal-backdrop" onClick={props.onClose}>
      <div className="household-modal" onClick={(e) => e.stopPropagation()}>
        <div className="household-modal-head">
          <div>
            <strong>{title}</strong>
          </div>
          <button type="button" onClick={props.onClose}>
            ✕
          </button>
        </div>
        <div className="household-modal-body">
          <div className="field">
            <span>{props.t.form.country}</span>
            <div className="two">
              {(["US", "KR"] as const).map((region) => (
                <button
                  key={region}
                  type="button"
                  className={props.form.region === region ? "is-active" : ""}
                  onClick={() => props.setForm((current) => ({ ...current, region }))}
                >
                  <i style={{ background: REGION_DOT[region] }} />
                  {region === "US" ? "미국" : "한국"}
                  <span className="mono muted">{region === "US" ? "USD" : "KRW"}</span>
                </button>
              ))}
            </div>
          </div>
          {isIncome ? (
            <label>
              {props.t.form.category}
              <div className="amount is-readonly">
                <input value={props.t.income} readOnly />
              </div>
            </label>
          ) : (
            <label>
              {props.t.form.category}
              <div className="amount">
                <select
                  value={props.form.category === "income" ? "other" : props.form.category}
                  onChange={(e) =>
                    props.setForm((current) => {
                      const cat = expenseCategories.find((c) => c.id === e.target.value);
                      return {
                        ...current,
                        category: e.target.value,
                        kind: cat?.kind || "expense",
                        startDate: e.target.value === "loan" || e.target.value === "card" ? "" : current.startDate,
                        endDate: e.target.value === "loan" || e.target.value === "card" ? "" : current.endDate,
                      };
                    })
                  }
                >
                  {expenseCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>
            </label>
          )}
          <div className="grid-2">
            <label>
              {props.t.form.name}
              <input
                value={props.form.name}
                onChange={(e) => props.setForm((current) => ({ ...current, name: e.target.value }))}
                style={{
                  height: "42px",
                  border: "1px solid #cfcbc2",
                  padding: "0 12px",
                  background: "#fff",
                }}
              />
            </label>
            <label>
              {props.t.form.amount}
              <div className="amount">
                <span>{currency === "USD" ? "$" : "₩"}</span>
                <input
                  value={props.form.amount}
                  onChange={(e) => props.setForm((current) => ({ ...current, amount: e.target.value }))}
                  inputMode="numeric"
                  placeholder="0"
                />
              </div>
            </label>
          </div>
          <div className="field">
            <span>
              {props.t.form.repeat}
              {props.form.repeatRule === "monthly" ? ` · ${props.t.form.date}` : ""}
              {props.form.repeatRule === "weekly" || props.form.repeatRule === "biweekly"
                ? ` · ${props.t.form.dayOfWeek}`
                : ""}
            </span>
            <div
              className={`repeat-date-row ${
                props.form.repeatRule === "once"
                  ? "is-once"
                  : props.form.repeatRule === "monthly"
                    ? "is-monthly"
                    : "is-weekly"
              }`}
            >
              <div className="amount repeat-select">
                <select
                  value={props.form.repeatRule}
                  onChange={(e) =>
                    props.setForm((current) => ({
                      ...current,
                      repeatRule: e.target.value as "monthly" | "weekly" | "biweekly" | "once",
                    }))
                  }
                >
                  <option value="monthly">{props.t.form.monthly}</option>
                  <option value="weekly">{props.t.form.weekly}</option>
                  <option value="biweekly">{props.t.form.biweekly}</option>
                  <option value="once">{props.t.form.once}</option>
                </select>
              </div>
              {props.form.repeatRule === "monthly" ? (
                <div className="day-picker">
                  <button
                    type="button"
                    className={props.form.dayOfMonth === "1" ? "is-active" : ""}
                    onClick={() => props.setForm((current) => ({ ...current, dayOfMonth: "1" }))}
                  >
                    {props.t.form.dayFirst}
                  </button>
                  <button
                    type="button"
                    className={props.form.dayOfMonth === "31" ? "is-active" : ""}
                    onClick={() => props.setForm((current) => ({ ...current, dayOfMonth: "31" }))}
                  >
                    {props.t.form.dayLast}
                  </button>
                  <div className="amount day-picker-custom">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={props.form.dayOfMonth}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/[^\d]/g, "").slice(0, 2);
                        const next = raw && Number(raw) > 31 ? "31" : raw;
                        props.setForm((current) => ({ ...current, dayOfMonth: next }));
                      }}
                      placeholder="15"
                      aria-label={props.t.form.dayCustom}
                    />
                    <span>{props.t.dayLabel}</span>
                  </div>
                </div>
              ) : null}
              {props.form.repeatRule === "weekly" || props.form.repeatRule === "biweekly" ? (
                <div className="amount day-of-week-select">
                  <select
                    value={props.form.dayOfWeek}
                    onChange={(e) => props.setForm((current) => ({ ...current, dayOfWeek: e.target.value }))}
                  >
                    {DAYS_OF_WEEK.map((day) => (
                      <option key={day.value} value={day.value}>
                        {day.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>
          </div>
          {!isDebtCategory ? (
            <div className="grid-2">
              <label>
                {props.t.form.startDate}
                <div className="amount">
                  <input
                    type="date"
                    value={props.form.startDate}
                    onChange={(e) => props.setForm((current) => ({ ...current, startDate: e.target.value }))}
                  />
                </div>
              </label>
              <label>
                {props.t.form.endDate} ({props.t.form.endDateOptional})
                <div className="amount">
                  <input
                    type="date"
                    value={props.form.endDate}
                    onChange={(e) => props.setForm((current) => ({ ...current, endDate: e.target.value }))}
                  />
                </div>
              </label>
            </div>
          ) : null}
          {props.form.category === "loan" ? (
            <div className="debt-extra" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {props.form.region === "KR" ? (
                <div className="field">
                  <span>{props.t.form.loanPaymentType}</span>
                  <div className="loan-payment-types">
                    {LOAN_PAYMENT_TYPES.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={props.form.loanPaymentType === item.id ? "is-active" : ""}
                        onClick={() =>
                          props.setForm((current) => ({ ...current, loanPaymentType: item.id }))
                        }
                      >
                        {props.t.form[item.labelKey]}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className="grid-2">
                <label>
                  {props.t.form.debtBalance}
                  <div className="amount">
                    <span>{currency === "USD" ? "$" : "₩"}</span>
                    <input
                      value={props.form.debtBalance}
                      onChange={(e) => props.setForm((current) => ({ ...current, debtBalance: e.target.value }))}
                    />
                  </div>
                </label>
                <label>
                  {props.t.form.debtRate}
                  <div className="amount">
                    <input
                      value={props.form.debtRate}
                      onChange={(e) => props.setForm((current) => ({ ...current, debtRate: e.target.value }))}
                    />
                    <span>%</span>
                  </div>
                </label>
              </div>
            </div>
          ) : null}
          {props.form.category === "card" ? (
            <div className="debt-extra">
              <label>
                {props.t.form.creditLimit}
                <div className="amount">
                  <span>{currency === "USD" ? "$" : "₩"}</span>
                  <input
                    value={props.form.creditLimit}
                    onChange={(e) => props.setForm((current) => ({ ...current, creditLimit: e.target.value }))}
                    placeholder="0"
                  />
                </div>
              </label>
            </div>
          ) : null}
          <label>
            {props.t.form.note}
            <div className="amount">
              <input
                value={props.form.note}
                onChange={(e) => props.setForm((current) => ({ ...current, note: e.target.value }))}
                placeholder={props.t.form.noteOptional}
                style={{ textAlign: "left" }}
              />
            </div>
          </label>
        </div>
        <div className="household-modal-foot">
          <div>
            {props.onDelete ? (
              <button type="button" className="linkish" onClick={props.onDelete}>
                {props.t.actions.delete}
              </button>
            ) : (
              <span className="muted">
                {props.form.name || props.t.newItem} · {props.t.listRepeat.monthly} {props.form.dayOfMonth || "—"}
                {props.t.dayLabel}
              </span>
            )}
          </div>
          <div className="actions">
            <button type="button" onClick={props.onClose}>
              {props.t.actions.cancel}
            </button>
            <button type="button" className="household-btn-primary" disabled={props.pending} onClick={props.onSubmit}>
              {props.t.actions.save}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function LegendHelp() {
  const [open, setOpen] = useState(false);

  return (
    <div className={`household-legend-help ${open ? "is-open" : ""}`}>
      <button
        type="button"
        className="household-legend-trigger"
        aria-label="범례 보기"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        ?
      </button>
      {open ? (
        <>
          <button type="button" className="household-legend-backdrop" aria-label="닫기" onClick={() => setOpen(false)} />
          <div className="household-legend-pop" role="dialog" aria-label="범례">
            <div className="household-legend-pop-title">색상 안내</div>
            <div className="household-legend">
              {HOUSEHOLD_CATEGORIES.map((item) => (
                <div key={item.id}>
                  <span style={{ background: item.color }} />
                  {item.label}
                </div>
              ))}
              <div className="spacer" />
              <div>
                <i style={{ background: REGION_BG.US }} />
                미국
              </div>
              <div>
                <i style={{ background: REGION_BG.KR }} />
                한국
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

function selectedLabel(count: number) {
  return count ? `${count}건` : "0건";
}

function formatSelectedDate(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  if (!year || !month || !day) return dateKey;
  return `${month}월 ${day}일`;
}

function buildWeeks(year: number, monthIndex: number) {
  const first = new Date(year, monthIndex, 1);
  const start = new Date(first);
  start.setDate(1 - first.getDay());
  const weeks: Array<Array<{ day: number; inMonth: boolean; date: string }>> = [];
  for (let w = 0; w < 6; w += 1) {
    const days = [];
    for (let d = 0; d < 7; d += 1) {
      const date = new Date(start);
      date.setDate(start.getDate() + w * 7 + d);
      days.push({
        day: date.getDate(),
        inMonth: date.getMonth() === monthIndex,
        date: toDateKey(date.getFullYear(), date.getMonth(), date.getDate()),
      });
    }
    weeks.push(days);
  }
  if (weeks[5]?.every((day) => !day.inMonth)) weeks.pop();
  return weeks;
}
