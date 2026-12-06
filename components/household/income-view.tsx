"use client";

import React, { useMemo, useRef, useState, useTransition } from "react";
import { deletePaystubAction, downloadPaystubAction, uploadPaystubAction } from "@/lib/actions/household-income";
import { formatMoney } from "@/lib/household/logic";
import type { HouseholdEntry, HouseholdIncomeDocument, HouseholdIncomeItem, HouseholdRegion, HouseholdSnapshot } from "@/lib/household/types";
import type { getSiteCopy } from "@/lib/site-copy";

type Copy = ReturnType<typeof getSiteCopy>["household"];

interface IncomeViewProps {
  snapshot: HouseholdSnapshot;
  region: HouseholdRegion;
  t: Copy;
  pending: boolean;
  onReload: () => Promise<void>;
  onAddIncome: () => void;
  onEditIncome: (entry: HouseholdEntry) => void;
  onDeleteIncome: (id: string) => void;
  RegionToggle: React.ReactNode;
}

function kindLabel(kind: HouseholdIncomeItem["kind"], t: Copy) {
  if (kind === "earning") return t.incomeTab.earnings;
  if (kind === "deduction") return t.incomeTab.deductions;
  if (kind === "contribution") return t.incomeTab.contributions;
  return t.incomeTab.otherItems;
}

function groupItems(items: HouseholdIncomeItem[]) {
  return {
    earning: items.filter((item) => item.kind === "earning"),
    deduction: items.filter((item) => item.kind === "deduction"),
    contribution: items.filter((item) => item.kind === "contribution"),
    other: items.filter((item) => item.kind === "other"),
  };
}

export function IncomeView(props: IncomeViewProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [uploading, startUpload] = useTransition();

  const incomeEntries = useMemo(() => {
    const rows = props.snapshot.entries.filter((entry) => entry.kind === "income" || entry.category === "income");
    if (props.region === "ALL") return rows;
    return rows.filter((entry) => entry.region === props.region);
  }, [props.snapshot.entries, props.region]);

  const documents = useMemo(() => {
    const rows = props.snapshot.incomeDocuments || [];
    if (props.region === "ALL") return rows;
    return rows.filter((doc) => doc.region === props.region);
  }, [props.snapshot.incomeDocuments, props.region]);

  const selected = documents.find((doc) => doc.id === selectedId) || documents[0] || null;

  function handleUpload(file: File | null) {
    if (!file) return;
    setError("");
    const formData = new FormData();
    formData.set("file", file);
    startUpload(async () => {
      try {
        const doc = await uploadPaystubAction(formData);
        await props.onReload();
        setSelectedId(doc.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Upload failed");
      } finally {
        if (fileRef.current) fileRef.current.value = "";
      }
    });
  }

  function handleDownload(doc: HouseholdIncomeDocument) {
    setError("");
    startUpload(async () => {
      try {
        const file = await downloadPaystubAction(doc.id);
        const binary = atob(file.base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        const blob = new Blob([bytes], { type: file.fileMime });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = file.fileName || "paystub.pdf";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Download failed");
      }
    });
  }

  function handleDeleteDoc(id: string) {
    if (!window.confirm("Delete this paystub?")) return;
    setError("");
    startUpload(async () => {
      try {
        await deletePaystubAction(id);
        if (selectedId === id) setSelectedId(null);
        await props.onReload();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Delete failed");
      }
    });
  }

  const busy = props.pending || uploading;
  const groups = selected ? groupItems(selected.items) : null;

  return (
    <div className="household-panel">
      <header className="household-header" style={{ justifyContent: "flex-end" }}>
        {props.RegionToggle}
      </header>

      {error ? <div className="household-error">{error}</div> : null}

      <section className="household-card" style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 12 }}>
          <strong>{props.t.incomeTab.recurringTitle}</strong>
          <button type="button" className="household-btn-primary" onClick={props.onAddIncome} disabled={busy}>
            {props.t.incomeTab.addIncome}
          </button>
        </div>
        {incomeEntries.length === 0 ? (
          <p className="muted">{props.t.incomeTab.recurringEmpty}</p>
        ) : (
          <div className="household-list">
            {incomeEntries.map((entry) => (
              <div key={entry.id} className="household-list-row">
                <div>
                  <strong>{entry.name}</strong>
                  <div className="muted">
                    {entry.region} · {props.t.listRepeat[entry.repeatRule] || entry.repeatRule}
                    {entry.startDate ? ` · ${entry.startDate}` : ""}
                    {entry.endDate ? ` ~ ${entry.endDate}` : ""}
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div>{formatMoney(entry.amount, entry.currency)}</div>
                  <div className="row-actions" style={{ justifyContent: "flex-end", marginTop: 6 }}>
                    <button type="button" onClick={() => props.onEditIncome(entry)}>
                      {props.t.listActions.edit}
                    </button>
                    <button type="button" onClick={() => props.onDeleteIncome(entry.id)}>
                      {props.t.listActions.delete}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="household-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 8 }}>
          <strong>{props.t.incomeTab.paystubsTitle}</strong>
          <button
            type="button"
            className="household-btn-primary"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            {uploading ? props.t.incomeTab.uploading : props.t.incomeTab.upload}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp"
            style={{ display: "none" }}
            onChange={(e) => handleUpload(e.target.files?.[0] || null)}
          />
        </div>
        <p className="muted" style={{ marginBottom: 12 }}>{props.t.incomeTab.uploadHint}</p>

        {documents.length === 0 ? (
          <p className="muted">{props.t.incomeTab.emptyDocs}</p>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {documents.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => setSelectedId(doc.id)}
                  className={selected?.id === doc.id ? "is-active" : ""}
                  style={{
                    textAlign: "left",
                    border: selected?.id === doc.id ? "2px solid var(--hh-blue)" : "1px solid #cfcbc2",
                    background: selected?.id === doc.id ? "#E7EAFB" : "#fff",
                    padding: "12px",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <strong>{doc.employer || doc.fileName}</strong>
                    <span>{formatMoney(doc.netPay, doc.currency)}</span>
                  </div>
                  <div className="muted">
                    {doc.payDate || "—"} · {doc.employeeName || doc.fileName}
                  </div>
                </button>
              ))}
            </div>

            {selected ? (
              <div style={{ borderTop: "1px solid #e5e1d8", paddingTop: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
                  <div>
                    <h3 style={{ margin: 0 }}>{selected.employer || selected.fileName}</h3>
                    <div className="muted">{selected.employeeName}</div>
                  </div>
                  <div className="row-actions">
                    <button type="button" onClick={() => handleDownload(selected)} disabled={busy}>
                      {props.t.incomeTab.download}
                    </button>
                    <button type="button" onClick={() => handleDeleteDoc(selected.id)} disabled={busy}>
                      {props.t.incomeTab.deleteDoc}
                    </button>
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
                  <div>
                    <div className="muted">{props.t.incomeTab.period}</div>
                    <div>
                      {selected.payPeriodStart || "—"}
                      {selected.payPeriodEnd ? ` ~ ${selected.payPeriodEnd}` : ""}
                    </div>
                  </div>
                  <div>
                    <div className="muted">{props.t.incomeTab.payDate}</div>
                    <div>{selected.payDate || "—"}</div>
                  </div>
                  <div>
                    <div className="muted">{props.t.incomeTab.gross}</div>
                    <strong>{formatMoney(selected.grossPay, selected.currency)}</strong>
                  </div>
                  <div>
                    <div className="muted">{props.t.incomeTab.net}</div>
                    <strong>{formatMoney(selected.netPay, selected.currency)}</strong>
                  </div>
                </div>

                {(["earning", "deduction", "contribution", "other"] as const).map((kind) => {
                  const rows = groups?.[kind] || [];
                  if (!rows.length) return null;
                  return (
                    <div key={kind} style={{ marginBottom: 12 }}>
                      <div className="muted" style={{ marginBottom: 6 }}>{kindLabel(kind, props.t)}</div>
                      {rows.map((item) => (
                        <div key={item.id} className="household-list-row">
                          <div>{item.name}</div>
                          <div style={{ textAlign: "right" }}>
                            <div>{formatMoney(item.amount, selected.currency)}</div>
                            {item.ytdAmount != null ? (
                              <div className="muted">{props.t.incomeTab.ytd} {formatMoney(item.ytdAmount, selected.currency)}</div>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}
