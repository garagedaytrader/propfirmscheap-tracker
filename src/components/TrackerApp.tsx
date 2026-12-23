"use client";

import Image from "next/image";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { FirmCombobox } from "@/components/FirmCombobox";
import { EXPENSE_CATEGORIES } from "@/lib/firms";
import { formatMoney } from "@/lib/money";
import { downloadNetSheetPdf } from "@/lib/pdf";
import type { LedgerEntry, TrackerSummary } from "@/lib/summary";

type User = { id: string; email: string; displayName: string | null; isOwner: boolean };
type RangePreset = "all" | "ytd" | "month" | "custom";
type SortKey = "firmName" | "expensesCents" | "withdrawalsCents" | "netCents";

const emptyForm = {
  firmName: "",
  kind: "expense" as "expense" | "withdrawal",
  category: "Eval Fee",
  amount: "",
  occurredOn: new Date().toISOString().slice(0, 10),
  note: "",
  isLumpSum: false,
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
    credentials: "same-origin",
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

function rangeQuery(preset: RangePreset, from: string, to: string): string {
  const params = new URLSearchParams({ range: preset });
  if (preset === "custom") {
    params.set("from", from);
    params.set("to", to);
  }
  return params.toString();
}

export function TrackerApp() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<"signup" | "login">("signup");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [displayName, setDisplayName] = useState("");

  const [summary, setSummary] = useState<TrackerSummary | null>(null);
  const [loadError, setLoadError] = useState("");
  const [preset, setPreset] = useState<RangePreset>("all");
  const [from, setFrom] = useState(`${new Date().getFullYear()}-01-01`);
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [sortKey, setSortKey] = useState<SortKey>("netCents");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [firmFilter, setFirmFilter] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState("");
  const [formOk, setFormOk] = useState("");
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<LedgerEntry | null>(null);
  const [ownerExportOpen, setOwnerExportOpen] = useState(false);
  const [ownerExportCode, setOwnerExportCode] = useState("");
  const [ownerExportError, setOwnerExportError] = useState("");
  const [ownerExportBusy, setOwnerExportBusy] = useState(false);
  const [webhookPingOpen, setWebhookPingOpen] = useState(false);
  const [webhookPingCode, setWebhookPingCode] = useState("");
  const [webhookPingError, setWebhookPingError] = useState("");
  const [webhookPingResult, setWebhookPingResult] = useState("");
  const [webhookPingBusy, setWebhookPingBusy] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [confirmNextPassword, setConfirmNextPassword] = useState("");
  const [changePasswordError, setChangePasswordError] = useState("");
  const [changePasswordOk, setChangePasswordOk] = useState("");
  const [changePasswordBusy, setChangePasswordBusy] = useState(false);
  const [ownerResetOpen, setOwnerResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetOwnerCode, setResetOwnerCode] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [confirmResetPassword, setConfirmResetPassword] = useState("");
  const [ownerResetError, setOwnerResetError] = useState("");
  const [ownerResetOk, setOwnerResetOk] = useState("");
  const [ownerResetBusy, setOwnerResetBusy] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteAccountError, setDeleteAccountError] = useState("");
  const [deleteAccountBusy, setDeleteAccountBusy] = useState(false);
  const [accountDeleted, setAccountDeleted] = useState(false);
  const [clearEntriesOpen, setClearEntriesOpen] = useState(false);
  const [clearEntriesPassword, setClearEntriesPassword] = useState("");
  const [clearEntriesError, setClearEntriesError] = useState("");
  const [clearEntriesBusy, setClearEntriesBusy] = useState(false);

  const loadSummary = useCallback(async () => {
    setLoadError("");
    try {
      const data = await api<TrackerSummary & { user: User }>(`/api/summary?${rangeQuery(preset, from, to)}`);
      setSummary(data);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load tracker.");
    }
  }, [preset, from, to]);

  useEffect(() => {
    api<{ user: User | null }>("/api/auth/me")
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setBooting(false));
  }, []);

  useEffect(() => {
    if (user) void loadSummary();
  }, [user, loadSummary]);

  const firmsSorted = useMemo(() => {
    const rows = [...(summary?.firms ?? [])];
    rows.sort((a, b) => {
      const left = a[sortKey];
      const right = b[sortKey];
      if (typeof left === "string" && typeof right === "string") {
        return sortDir === "asc" ? left.localeCompare(right) : right.localeCompare(left);
      }
      return sortDir === "asc" ? Number(left) - Number(right) : Number(right) - Number(left);
    });
    return rows;
  }, [summary, sortKey, sortDir]);

  const visibleEntries = useMemo(() => {
    const entries = summary?.entries ?? [];
    return firmFilter ? entries.filter((entry) => entry.firmId === firmFilter) : entries;
  }, [summary, firmFilter]);

  const maxBar = Math.max(
    1,
    ...firmsSorted.map((firm) => Math.max(firm.expensesCents, firm.withdrawalsCents)),
  );

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir(key === "firmName" ? "asc" : "desc");
    }
  }

  async function onAuth(event: FormEvent) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError("");
    if (authMode === "signup" && password !== confirmPassword) {
      setAuthError("Passwords do not match");
      setAuthBusy(false);
      return;
    }
    try {
      const path = authMode === "signup" ? "/api/auth/register" : "/api/auth/login";
      const data = await api<{ user: User }>(path, {
        method: "POST",
        body: JSON.stringify({ email, password, displayName }),
      });
      setUser(data.user);
      setPassword("");
      setConfirmPassword("");
      setAccountDeleted(false);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Could not sign in.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function onLogout() {
    await api("/api/auth/logout", { method: "POST", body: "{}" });
    setUser(null);
    setSummary(null);
    setFirmFilter(null);
  }

  async function onClearEntries(event: FormEvent) {
    event.preventDefault();
    setClearEntriesBusy(true);
    setClearEntriesError("");
    try {
      await api("/api/entries/clear", {
        method: "POST",
        body: JSON.stringify({ password: clearEntriesPassword }),
      });
      setClearEntriesOpen(false);
      setClearEntriesPassword("");
      setFirmFilter(null);
      setEditing(null);
      await loadSummary();
    } catch (error) {
      setClearEntriesError(error instanceof Error ? error.message : "Could not delete entries.");
    } finally {
      setClearEntriesBusy(false);
    }
  }

  async function onDeleteAccount(event: FormEvent) {
    event.preventDefault();
    setDeleteAccountBusy(true);
    setDeleteAccountError("");
    try {
      await api("/api/auth/delete-account", {
        method: "POST",
        body: JSON.stringify({ password: deletePassword }),
      });
      setDeleteAccountOpen(false);
      setDeletePassword("");
      setUser(null);
      setSummary(null);
      setFirmFilter(null);
      setAccountDeleted(true);
      setAuthMode("login");
    } catch (error) {
      setDeleteAccountError(error instanceof Error ? error.message : "Could not delete account.");
    } finally {
      setDeleteAccountBusy(false);
    }
  }

  async function onSaveEntry(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFormError("");
    setFormOk("");
    const payload = {
      firmName: form.firmName,
      kind: form.kind,
      category: form.kind === "expense" ? form.category : null,
      amount: form.amount,
      occurredOn: form.occurredOn,
      note: form.note,
      isLumpSum: form.isLumpSum,
    };
    try {
      if (editing) {
        await api(`/api/entries/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) });
        setFormOk("Entry updated.");
      } else {
        await api("/api/entries", { method: "POST", body: JSON.stringify(payload) });
        setFormOk(form.isLumpSum ? "Lump-sum total saved." : "Entry saved.");
      }
      setForm({ ...emptyForm, occurredOn: form.occurredOn, firmName: form.firmName, kind: form.kind });
      setEditing(null);
      await loadSummary();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not save entry.");
    } finally {
      setSaving(false);
    }
  }

  function startEdit(entry: LedgerEntry) {
    setEditing(entry);
    setForm({
      firmName: entry.firmName,
      kind: entry.kind,
      category: entry.category || "Eval Fee",
      amount: (entry.amountCents / 100).toFixed(2),
      occurredOn: entry.occurredOn,
      note: entry.note || "",
      isLumpSum: entry.isLumpSum,
    });
    setFormError("");
    setFormOk("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onDelete(entry: LedgerEntry) {
    if (!window.confirm(`Delete this ${entry.kind} for ${entry.firmName}?`)) return;
    await api(`/api/entries/${entry.id}`, { method: "DELETE" });
    if (editing?.id === entry.id) {
      setEditing(null);
      setForm(emptyForm);
    }
    await loadSummary();
  }

  function downloadCsv(kind: "summary" | "ledger") {
    window.location.href = `/api/export/csv?kind=${kind}&${rangeQuery(preset, from, to)}`;
  }

  async function onChangePassword(event: FormEvent) {
    event.preventDefault();
    setChangePasswordBusy(true);
    setChangePasswordError("");
    setChangePasswordOk("");
    if (nextPassword !== confirmNextPassword) {
      setChangePasswordError("Passwords do not match");
      setChangePasswordBusy(false);
      return;
    }
    try {
      const data = await api<{ user: User }>("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword: nextPassword }),
      });
      setUser(data.user);
      setCurrentPassword("");
      setNextPassword("");
      setConfirmNextPassword("");
      setChangePasswordOk("Password updated.");
    } catch (error) {
      setChangePasswordError(error instanceof Error ? error.message : "Could not change password.");
    } finally {
      setChangePasswordBusy(false);
    }
  }

  async function onOwnerReset(event: FormEvent) {
    event.preventDefault();
    setOwnerResetBusy(true);
    setOwnerResetError("");
    setOwnerResetOk("");
    if (resetPassword !== confirmResetPassword) {
      setOwnerResetError("Passwords do not match");
      setOwnerResetBusy(false);
      return;
    }
    try {
      await api("/api/auth/owner-reset", {
        method: "POST",
        body: JSON.stringify({ email: resetEmail, ownerCode: resetOwnerCode, newPassword: resetPassword }),
      });
      setOwnerResetOk("Password reset. You can log in with the new password.");
      setResetOwnerCode("");
      setResetPassword("");
      setConfirmResetPassword("");
      setAuthMode("login");
      setEmail(resetEmail);
    } catch (error) {
      setOwnerResetError(error instanceof Error ? error.message : "Could not reset password.");
    } finally {
      setOwnerResetBusy(false);
    }
  }

  async function onWebhookPing(event: FormEvent) {
    event.preventDefault();
    setWebhookPingBusy(true);
    setWebhookPingError("");
    setWebhookPingResult("");
    try {
      const response = await fetch("/api/admin/webhook-test", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "content-type": "application/json",
          "X-Owner-Code": webhookPingCode,
        },
        body: "{}",
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string | null;
        hasSecret?: boolean;
        httpStatus?: number | null;
        ok?: boolean;
      };
      if (typeof data.hasSecret === "boolean") {
        setWebhookPingResult(
          `hasSecret: ${data.hasSecret ? "yes" : "no"}; httpStatus: ${data.httpStatus ?? "none"}; error: ${data.error || "none"}`,
        );
      }
      if (!response.ok && typeof data.hasSecret !== "boolean") {
        throw new Error(data.error || "Could not send the sign-up ping.");
      }
    } catch (error) {
      setWebhookPingError(error instanceof Error ? error.message : "Could not send the sign-up ping.");
    } finally {
      setWebhookPingBusy(false);
    }
  }

  async function downloadMemberEmails(event: FormEvent) {
    event.preventDefault();
    setOwnerExportBusy(true);
    setOwnerExportError("");
    try {
      const response = await fetch("/api/admin/members/csv", {
        credentials: "same-origin",
        headers: { "X-Owner-Code": ownerExportCode },
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Could not download member emails.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "propfirmscheap-members.csv";
      link.click();
      URL.revokeObjectURL(url);
      setOwnerExportOpen(false);
      setOwnerExportCode("");
    } catch (error) {
      setOwnerExportError(error instanceof Error ? error.message : "Could not download member emails.");
    } finally {
      setOwnerExportBusy(false);
    }
  }

  if (booting) {
    return (
      <main className="wrap page">
        <p className="muted">Loading tracker…</p>
      </main>
    );
  }

  if (!user) {
    return (
      <>
        <div className="nav-wrap">
          <div className="nav">
            <div className="logo"><Image src="/pfc-logo.png" alt="" width={26} height={26} /><span className="wordmark">PropFirms<span>Cheap</span><b>.com</b></span></div>
            <div className="nav-actions">
              <a className="btn ghost small" href="https://propfirmscheap.com" target="_blank" rel="noreferrer">Deals</a>
            </div>
          </div>
        </div>
        <main className="wrap page">
          <section className="hero">
            <div className="pill"><span className="dot" /> Free member tool</div>
            <h1>Track every prop firm <em>expense vs. withdrawal</em></h1>
            <p className="lead">
              Create a free account, log eval fees and payouts from any device, and keep a live Net P&amp;L sheet
              for Take Profit Trader, Topstep, Apex, or any custom firm you trade.
            </p>
          </section>

          <section className="grid-2">
            <div className="card">
              <h2>What you get</h2>
              <p className="muted">A clean running sheet of money in versus money out, per firm and overall.</p>
              <div className="preview-kpis" style={{ marginTop: 16 }}>
                <div className="kpi"><span>Withdrawals</span><strong className="pos">$4,820.00</strong></div>
                <div className="kpi"><span>Expenses</span><strong className="neg">$1,265.00</strong></div>
                <div className="kpi"><span>Net P&amp;L</span><strong className="pos">$3,555.00</strong></div>
                <div className="kpi"><span>ROI</span><strong>281.0%</strong></div>
              </div>
              <ul className="feature-list">
                <li>Suggested partner firms plus any custom firm name you type in.</li>
                <li>Expenses by category, withdrawals, lump-sum totals, edits, and deletes.</li>
                <li>Live Net P&amp;L, ROI, date filters, and a per-firm comparison chart.</li>
                <li>Download a CSV or branded PDF net sheet whenever you want.</li>
              </ul>
            </div>

            <div className="card">
              {accountDeleted && <div className="ok" style={{ marginBottom: 14 }}>Your account and saved data were permanently deleted.</div>}
              <div className="tabs">
                <button type="button" className={`tab ${authMode === "signup" ? "active" : ""}`} onClick={() => setAuthMode("signup")}>Create free account</button>
                <button type="button" className={`tab ${authMode === "login" ? "active" : ""}`} onClick={() => setAuthMode("login")}>Log in</button>
              </div>
              <form className="form" onSubmit={onAuth}>
                {authMode === "signup" && (
                  <label>Display name (optional)
                    <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} placeholder="Alex Trader" />
                  </label>
                )}
                <label>Email
                  <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@email.com" />
                </label>
                <label>Password
                  <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" />
                </label>
                {authMode === "signup" && (
                  <label>Confirm password
                    <input type="password" required minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Re-enter password" />
                  </label>
                )}
                {authError && <div className="error">{authError}</div>}
                <button className="btn primary block" disabled={authBusy} type="submit">
                  {authBusy ? "Please wait…" : authMode === "signup" ? "Create account" : "Log in"}
                </button>
                <p className="hint">Your sheet is saved to your account and available on any device after you log in.</p>
                <button
                  className="text-link"
                  type="button"
                  onClick={() => {
                    setOwnerResetError("");
                    setOwnerResetOk("");
                    setResetEmail(email);
                    setConfirmResetPassword("");
                    setOwnerResetOpen(true);
                  }}
                >
                  Owner reset
                </button>
              </form>
            </div>
          </section>
          <p className="footer-note">PropFirmsCheap.com · Free member tracker · Not financial advice</p>
        </main>
        {ownerResetOpen && (
          <div className="modal-backdrop" role="presentation" onClick={() => setOwnerResetOpen(false)}>
            <div
              className="modal card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="owner-reset-title"
              onClick={(event) => event.stopPropagation()}
            >
              <h2 id="owner-reset-title">Owner reset</h2>
              <p className="muted">Reset a member password with the private owner code.</p>
              <form className="form" onSubmit={(event) => void onOwnerReset(event)}>
                <label>Email
                  <input type="email" required value={resetEmail} onChange={(event) => setResetEmail(event.target.value)} />
                </label>
                <label>Owner code
                  <input type="password" autoComplete="off" required value={resetOwnerCode} onChange={(event) => setResetOwnerCode(event.target.value)} />
                </label>
                <label>New password
                  <input type="password" required minLength={8} value={resetPassword} onChange={(event) => setResetPassword(event.target.value)} />
                </label>
                <label>Confirm new password
                  <input type="password" required minLength={8} value={confirmResetPassword} onChange={(event) => setConfirmResetPassword(event.target.value)} />
                </label>
                {ownerResetError && <div className="error">{ownerResetError}</div>}
                {ownerResetOk && <div className="ok">{ownerResetOk}</div>}
                <div className="actions">
                  <button className="btn primary" type="submit" disabled={ownerResetBusy}>
                    {ownerResetBusy ? "Resetting…" : "Reset password"}
                  </button>
                  <button className="btn ghost" type="button" onClick={() => setOwnerResetOpen(false)}>Cancel</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </>
    );
  }

  const totals = summary?.totals;
  const netClass = (totals?.netCents ?? 0) >= 0 ? "pos" : "neg";

  return (
    <>
      <div className="nav-wrap">
        <div className="nav">
          <div className="logo"><Image src="/pfc-logo.png" alt="" width={26} height={26} /><span className="wordmark">PropFirms<span>Cheap</span><b>.com</b></span></div>
          <div className="nav-actions">
            <span className="user-chip">{user.displayName || user.email}</span>
            <button className="btn ghost small" type="button" onClick={() => downloadCsv("summary")}>CSV sheet</button>
            <button className="btn ghost small" type="button" onClick={() => downloadCsv("ledger")}>CSV ledger</button>
            {user.isOwner && (
              <button
                className="btn ghost small"
                type="button"
                onClick={() => {
                  setOwnerExportError("");
                  setOwnerExportCode("");
                  setOwnerExportOpen(true);
                }}
              >
                Member Emails (CSV)
              </button>
            )}
            {user.isOwner && (
              <button
                className="btn ghost small"
                type="button"
                onClick={() => {
                  setWebhookPingError("");
                  setWebhookPingResult("");
                  setWebhookPingCode("");
                  setWebhookPingOpen(true);
                }}
              >
                Test Sign-Up Ping
              </button>
            )}
            <button className="btn ghost small" type="button" onClick={() => summary && void downloadNetSheetPdf(summary, user)}>PDF net sheet</button>
            <button
              className="btn ghost small"
              type="button"
              onClick={() => {
                setChangePasswordError("");
                setChangePasswordOk("");
                setCurrentPassword("");
                setNextPassword("");
                setConfirmNextPassword("");
                setChangePasswordOpen(true);
              }}
            >
              Change Password
            </button>
            <button
              className="btn danger small"
              type="button"
              onClick={() => {
                setDeleteAccountError("");
                setDeletePassword("");
                setDeleteAccountOpen(true);
              }}
            >
              Delete Account
            </button>
            <button className="btn primary small" type="button" onClick={() => void onLogout()}>Sign out</button>
          </div>
        </div>
      </div>

      <main className="wrap page">
        <div className="toolbar">
          <div>
            <div className="pill"><span className="dot" /> Live Net P&amp;L</div>
            <h1 style={{ textAlign: "left", margin: "12px 0 0", fontSize: "clamp(28px, 4vw, 42px)" }}>Your expense vs. withdrawal sheet</h1>
          </div>
          <div className="filters">
            {([
              ["all", "All Time"],
              ["ytd", "YTD"],
              ["month", "This Month"],
              ["custom", "Custom Range"],
            ] as const).map(([key, label]) => (
              <button key={key} type="button" className={`chip ${preset === key ? "active" : ""}`} onClick={() => setPreset(key)}>{label}</button>
            ))}
            {preset === "custom" && (
              <>
                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </>
            )}
          </div>
        </div>

        {loadError && <div className="error">{loadError}</div>}

        <section className="kpis">
          <div className="kpi"><span>Total Withdrawals</span><strong className="pos">{formatMoney(totals?.withdrawalsCents ?? 0)}</strong></div>
          <div className="kpi"><span>Total Expenses</span><strong className="neg">{formatMoney(totals?.expensesCents ?? 0)}</strong></div>
          <div className="kpi"><span>Overall Net P&amp;L</span><strong className={netClass}>{formatMoney(totals?.netCents ?? 0)}</strong></div>
          <div className="kpi"><span>Overall ROI</span><strong>{totals?.roi ?? "—"}</strong></div>
          <div className="kpi"><span>Profitable Firms</span><strong>{totals ? `${totals.profitableFirms} / ${totals.firmCount}` : "0 / 0"}</strong></div>
        </section>

        <div className="grid-2" style={{ marginTop: 22 }}>
          <section className="card">
            <h2>{editing ? "Edit entry" : "Log expense or withdrawal"}</h2>
            <p className="muted">Add a single transaction or a lump-sum total for any suggested or custom firm.</p>
            <form className="form" onSubmit={onSaveEntry} style={{ marginTop: 14 }}>
              <label>Prop firm
                <FirmCombobox
                  value={form.firmName}
                  onChange={(firmName) => setForm((current) => ({ ...current, firmName }))}
                  userFirms={(summary?.userFirms ?? []).map((firm) => firm.name)}
                />
              </label>
              <div className="row-2">
                <label>Type
                  <select value={form.kind} onChange={(e) => setForm((current) => ({ ...current, kind: e.target.value as "expense" | "withdrawal" }))}>
                    <option value="expense">Expense</option>
                    <option value="withdrawal">Withdrawal / Payout</option>
                  </select>
                </label>
                <label>Amount (USD)
                  <input inputMode="decimal" required value={form.amount} onChange={(e) => setForm((current) => ({ ...current, amount: e.target.value }))} placeholder="149.00" />
                </label>
              </div>
              {form.kind === "expense" && (
                <label>Category
                  <select value={form.category} onChange={(e) => setForm((current) => ({ ...current, category: e.target.value }))}>
                    {EXPENSE_CATEGORIES.map((category) => <option key={category}>{category}</option>)}
                  </select>
                </label>
              )}
              <div className="row-2">
                <label>Date
                  <input type="date" required value={form.occurredOn} onChange={(e) => setForm((current) => ({ ...current, occurredOn: e.target.value }))} />
                </label>
                <label className="check" style={{ alignSelf: "end", paddingBottom: 12 }}>
                  <input type="checkbox" checked={form.isLumpSum} onChange={(e) => setForm((current) => ({ ...current, isLumpSum: e.target.checked }))} />
                  Lump-sum total for this firm
                </label>
              </div>
              <label>Note (optional)
                <textarea value={form.note} onChange={(e) => setForm((current) => ({ ...current, note: e.target.value }))} maxLength={500} placeholder="50K eval, payout #2, data feed…" />
              </label>
              {formError && <div className="error">{formError}</div>}
              {formOk && <div className="ok">{formOk}</div>}
              <div className="actions">
                <button className="btn primary" disabled={saving} type="submit">{saving ? "Saving…" : editing ? "Save changes" : "Add entry"}</button>
                {editing && (
                  <button className="btn ghost" type="button" onClick={() => { setEditing(null); setForm(emptyForm); }}>Cancel edit</button>
                )}
              </div>
            </form>
          </section>

          <section className="card">
            <h2>Expenses vs. withdrawals</h2>
            <p className="muted">Compare money spent and payouts received for each firm in this date range.</p>
            <div className="legend" style={{ margin: "12px 0" }}>
              <span><i className="swatch" style={{ background: "#ff4d4d" }} />Expenses</span>
              <span><i className="swatch" style={{ background: "#1fff8a" }} />Withdrawals</span>
            </div>
            {firmsSorted.length === 0 ? (
              <div className="empty">Log your first expense or payout to see the comparison chart.</div>
            ) : (
              <div className="chart">
                {firmsSorted.map((firm) => (
                  <div className="bar-row" key={firm.firmId}>
                    <div className="bar-name" title={firm.firmName}>{firm.firmName}</div>
                    <div className="bars">
                      <div className="bar-track"><div className="bar exp" style={{ width: `${(firm.expensesCents / maxBar) * 100}%` }} /></div>
                      <div className="bar-track"><div className="bar wd" style={{ width: `${(firm.withdrawalsCents / maxBar) * 100}%` }} /></div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="section-title">
          <h2>Per-firm net sheet</h2>
          {firmFilter && <button className="btn ghost small" type="button" onClick={() => setFirmFilter(null)}>Show all firms</button>}
        </div>
        {firmsSorted.length === 0 ? (
          <div className="empty">No firms in this date range yet. Add an expense or withdrawal to start your sheet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th onClick={() => toggleSort("firmName")}>Firm</th>
                  <th onClick={() => toggleSort("expensesCents")}>Total Expenses</th>
                  <th onClick={() => toggleSort("withdrawalsCents")}>Total Withdrawals</th>
                  <th onClick={() => toggleSort("netCents")}>Net P&amp;L</th>
                  <th>ROI %</th>
                  <th>Entries</th>
                </tr>
              </thead>
              <tbody>
                {firmsSorted.map((firm) => (
                  <tr key={firm.firmId}>
                    <td>
                      <button className="firm-link" type="button" onClick={() => setFirmFilter(firm.firmId)}>{firm.firmName}</button>
                    </td>
                    <td className="num">{formatMoney(firm.expensesCents)}</td>
                    <td className="num">{formatMoney(firm.withdrawalsCents)}</td>
                    <td className={`num ${firm.netCents >= 0 ? "pos" : "neg"}`}>{formatMoney(firm.netCents)}</td>
                    <td className="num">{firm.roi}</td>
                    <td className="num">{firm.entryCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="section-title">
          <h2>{firmFilter ? "Firm ledger" : "Full ledger"}</h2>
          {(summary?.totals.entryCount ?? 0) > 0 && (
            <button
              className="btn danger small"
              type="button"
              onClick={() => {
                setClearEntriesError("");
                setClearEntriesPassword("");
                setClearEntriesOpen(true);
              }}
            >
              Delete all entries
            </button>
          )}
        </div>
        {visibleEntries.length === 0 ? (
          <div className="empty">No entries to show.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Firm</th>
                  <th>Type</th>
                  <th>Category</th>
                  <th>Amount</th>
                  <th>Note</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleEntries.map((entry) => (
                  <tr key={entry.id}>
                    <td>{entry.occurredOn}</td>
                    <td>{entry.firmName}</td>
                    <td>{entry.kind === "expense" ? "Expense" : "Withdrawal"}{entry.isLumpSum ? " · lump sum" : ""}</td>
                    <td>{entry.category || "—"}</td>
                    <td className={`num ${entry.kind === "withdrawal" ? "pos" : "neg"}`}>{formatMoney(entry.amountCents)}</td>
                    <td>{entry.note || "—"}</td>
                    <td>
                      <div className="actions">
                        <button className="btn ghost small" type="button" onClick={() => startEdit(entry)}>Edit</button>
                        <button className="btn danger small" type="button" onClick={() => void onDelete(entry)}>Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="footer-note">Download your net sheet anytime. Custom firm names stay on your account and work like suggested firms.</p>
      </main>
      {ownerExportOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setOwnerExportOpen(false)}>
          <div
            className="modal card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="owner-export-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="owner-export-title">Member emails</h2>
            <p className="muted">Enter the private owner code to download the member list.</p>
            <form className="form" onSubmit={(event) => void downloadMemberEmails(event)}>
              <label>Owner code
                <input
                  type="password"
                  autoComplete="off"
                  value={ownerExportCode}
                  onChange={(event) => setOwnerExportCode(event.target.value)}
                  required
                />
              </label>
              {ownerExportError && <div className="error">{ownerExportError}</div>}
              <div className="actions">
                <button className="btn primary" type="submit" disabled={ownerExportBusy}>
                  {ownerExportBusy ? "Checking…" : "Download CSV"}
                </button>
                <button className="btn ghost" type="button" onClick={() => setOwnerExportOpen(false)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {webhookPingOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setWebhookPingOpen(false)}>
          <div
            className="modal card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="webhook-ping-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="webhook-ping-title">Test sign-up ping</h2>
            <p className="muted">Send a count-only ping to the signup webhook and show the delivery result.</p>
            <form className="form" onSubmit={(event) => void onWebhookPing(event)}>
              <label>Owner code
                <input
                  type="password"
                  autoComplete="off"
                  value={webhookPingCode}
                  onChange={(event) => setWebhookPingCode(event.target.value)}
                  required
                />
              </label>
              {webhookPingError && <div className="error">{webhookPingError}</div>}
              {webhookPingResult && <div className="ok">{webhookPingResult}</div>}
              <div className="actions">
                <button className="btn primary" type="submit" disabled={webhookPingBusy}>
                  {webhookPingBusy ? "Sending…" : "Send ping"}
                </button>
                <button className="btn ghost" type="button" onClick={() => setWebhookPingOpen(false)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {changePasswordOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setChangePasswordOpen(false)}>
          <div
            className="modal card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="change-password-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="change-password-title">Change password</h2>
            <p className="muted">Enter your current password and choose a new one.</p>
            <form className="form" onSubmit={(event) => void onChangePassword(event)}>
              <label>Current password
                <input type="password" required minLength={8} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
              </label>
              <label>New password
                <input type="password" required minLength={8} value={nextPassword} onChange={(event) => setNextPassword(event.target.value)} />
              </label>
              <label>Confirm new password
                <input type="password" required minLength={8} value={confirmNextPassword} onChange={(event) => setConfirmNextPassword(event.target.value)} />
              </label>
              {changePasswordError && <div className="error">{changePasswordError}</div>}
              {changePasswordOk && <div className="ok">{changePasswordOk}</div>}
              <div className="actions">
                <button className="btn primary" type="submit" disabled={changePasswordBusy}>
                  {changePasswordBusy ? "Saving…" : "Update password"}
                </button>
                <button className="btn ghost" type="button" onClick={() => setChangePasswordOpen(false)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {deleteAccountOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setDeleteAccountOpen(false)}>
          <div
            className="modal card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="delete-account-title">Delete account</h2>
            <p className="muted">
              This permanently deletes your account, all saved entries, and custom firms. This cannot be undone.
            </p>
            <form className="form" onSubmit={(event) => void onDeleteAccount(event)}>
              <label>Current password
                <input
                  type="password"
                  required
                  minLength={8}
                  value={deletePassword}
                  onChange={(event) => setDeletePassword(event.target.value)}
                />
              </label>
              {deleteAccountError && <div className="error">{deleteAccountError}</div>}
              <div className="actions">
                <button className="btn danger" type="submit" disabled={deleteAccountBusy}>
                  {deleteAccountBusy ? "Deleting…" : "Delete account"}
                </button>
                <button className="btn ghost" type="button" onClick={() => setDeleteAccountOpen(false)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {clearEntriesOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setClearEntriesOpen(false)}>
          <div
            className="modal card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-entries-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="clear-entries-title">Delete all entries</h2>
            <p className="muted">
              This permanently deletes all saved expense and withdrawal entries. This cannot be undone. Your account stays signed in.
            </p>
            <form className="form" onSubmit={(event) => void onClearEntries(event)}>
              <label>Current password
                <input
                  type="password"
                  required
                  minLength={8}
                  value={clearEntriesPassword}
                  onChange={(event) => setClearEntriesPassword(event.target.value)}
                />
              </label>
              {clearEntriesError && <div className="error">{clearEntriesError}</div>}
              <div className="actions">
                <button className="btn danger" type="submit" disabled={clearEntriesBusy}>
                  {clearEntriesBusy ? "Deleting…" : "Delete all entries"}
                </button>
                <button className="btn ghost" type="button" onClick={() => setClearEntriesOpen(false)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
