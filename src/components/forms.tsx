"use client";

import { useState } from "react";
import { AlertTriangle, FileSpreadsheet, RotateCcw, Upload } from "lucide-react";
import { useLibrary, type ModalName } from "@/components/app-context";
import { Button, ModalFrame } from "@/components/ui";
import { BookForm, CadetForm, CategoryForm, PasswordForm, ProfileForm, ResetPasswordForm, StaffForm } from "@/components/entry-forms";
import { CadetDetails, FineForm, IssueForm, ReceiptView, ReservationForm, ReturnForm, type ReceiptRecord } from "@/components/transaction-forms";
import { OfflineSetupForm } from "@/components/offline-vault-ui";
import type { Book, Cadet, Category, Librarian, Loan } from "@/lib/types";
import { apiFetch } from "@/lib/client-api";

function ImportForm({ onClose }: { onClose: () => void }) {
  const { action, notify } = useLibrary();
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);
  const readFile = async (file?: File) => {
    if (!file) return;
    try {
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!sheet) throw new Error("This file has no worksheet.");
      const parsed = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      if (!parsed.length) throw new Error("No data rows found in this file.");
      if (parsed.length > 500) throw new Error("Import at most 500 books at a time.");
      setRows(parsed); setFileName(file.name);
    } catch (error) { notify((error as Error).message, true); setRows([]); }
  };
  return <div className="entry-form"><div className="import-drop"><FileSpreadsheet size={28} /><strong>Import your collection</strong><p>Use CSV or Excel. Required columns: <b>code</b>, <b>title</b>, <b>author</b>. Optional: category, isbn, publisher, shelf, totalCopies.</p><label className="upload-trigger"><Upload size={16} /> Choose CSV or Excel<input type="file" accept=".csv,.xlsx,.xls" onChange={(e) => readFile(e.target.files?.[0])} /></label></div>{rows.length > 0 && <><div className="import-summary"><strong>{rows.length} rows ready</strong><span>{fileName}</span></div><div className="import-preview"><table className="data-table compact-table"><thead><tr>{Object.keys(rows[0]).slice(0, 5).map((key) => <th key={key}>{key.toUpperCase()}</th>)}</tr></thead><tbody>{rows.slice(0, 4).map((row, index) => <tr key={index}>{Object.keys(rows[0]).slice(0, 5).map((key) => <td key={key}>{String(row[key] ?? "").slice(0, 60)}</td>)}</tr>)}</tbody></table></div></>}<div className="form-actions"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={Upload} disabled={!rows.length || busy} onClick={async () => { setBusy(true); try { if (await action("importBooks", { rows })) onClose(); } finally { setBusy(false); } }}>{busy ? "Importing..." : `Import ${rows.length || ""} books`}</Button></div></div>;
}

function RestoreForm({ onClose }: { onClose: () => void }) {
  const { notify, signOut } = useLibrary();
  const [backup, setBackup] = useState<Record<string, unknown> | null>(null);
  const [fileName, setFileName] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const load = async (file?: File) => {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as Record<string, unknown>;
      if (parsed.format !== "mcs-library-backup" || parsed.version !== 1 || !parsed.data) throw new Error("This is not a valid MCS Library backup file.");
      setBackup(parsed); setFileName(file.name);
    } catch (error) { notify((error as Error).message, true); setBackup(null); }
  };
  const restore = async () => {
    if (!backup || confirm !== "RESTORE" || !window.confirm("Final confirmation: replace ALL current library records with this backup?")) return;
    setBusy(true);
    try {
      const response = await apiFetch("/api/backup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ backup }) });
      const result = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(result.error || "Restore failed.");
      notify(result.message || "Backup restored.");
      onClose();
      await signOut();
    } catch (error) { notify((error as Error).message, true); } finally { setBusy(false); }
  };
  const counts = backup?.data && typeof backup.data === "object" ? backup.data as Record<string, unknown[]> : null;
  return <div className="entry-form"><div className="danger-callout"><AlertTriangle size={21} /><div><strong>Restoring will replace all current records.</strong><p>Export a fresh backup before continuing. Librarian accounts will also be restored; you will need to sign in again.</p></div></div><div className="import-drop"><RotateCcw size={26} /><strong>Choose a library backup</strong><p>Select a JSON backup previously exported from this application.</p><label className="upload-trigger"><Upload size={16} /> Choose backup file<input type="file" accept=".json,application/json" onChange={(e) => load(e.target.files?.[0])} /></label></div>{backup && <div className="restore-preview"><strong>{fileName}</strong><span>Created {new Date(String(backup.exportedAt || "")).toLocaleString("en-PK")}</span><div>{["books", "cadets", "loans", "librarians"].map((key) => <div key={key}><b>{Array.isArray(counts?.[key]) ? counts[key].length : 0}</b><span>{key}</span></div>)}</div></div>}{backup && <label className="field"><span className="field-label">Type RESTORE to confirm</span><input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="RESTORE" /></label>}<div className="form-actions"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="danger" icon={RotateCcw} disabled={!backup || confirm !== "RESTORE" || busy} onClick={restore}>{busy ? "Restoring..." : "Restore backup"}</Button></div></div>;
}

export function ModalManager({ name, record, onClose }: { name: ModalName; record?: unknown; onClose: () => void }) {
  const { openModal } = useLibrary();
  if (!name) return null;
  if (name === "book") return <ModalFrame title={(record as Book | undefined)?.id ? "Edit book" : "Add a new book"} eyebrow="COLLECTION MANAGEMENT" wide onClose={onClose}><BookForm book={record as Book | undefined} onClose={onClose} /></ModalFrame>;
  if (name === "cadet") return <ModalFrame title={(record as Cadet | undefined)?.id ? "Edit cadet profile" : "Register a cadet"} eyebrow="CADET DIRECTORY" wide onClose={onClose}><CadetForm cadet={record as Cadet | undefined} onClose={onClose} /></ModalFrame>;
  if (name === "cadetDetails") return <ModalFrame title="Cadet profile" eyebrow="CADET DIRECTORY" wide onClose={onClose}><CadetDetails cadet={record as Cadet} onClose={onClose} /></ModalFrame>;
  if (name === "category") return <ModalFrame title={(record as Category | undefined)?.id ? "Edit category" : "Create category"} eyebrow="COLLECTION ORGANIZATION" onClose={onClose}><CategoryForm category={record as Category | undefined} onClose={onClose} /></ModalFrame>;
  if (name === "staff") return <ModalFrame title={(record as Librarian | undefined)?.id ? "Edit librarian" : "Add librarian"} eyebrow="TEAM MANAGEMENT" onClose={onClose}><StaffForm staff={record as Librarian | undefined} onClose={onClose} /></ModalFrame>;
  if (name === "resetPassword") return <ModalFrame title="Reset librarian password" eyebrow="ACCOUNT SECURITY" onClose={onClose}><ResetPasswordForm staff={record as Librarian} onClose={onClose} /></ModalFrame>;
  if (name === "issue") return <ModalFrame title="Issue books" eyebrow="CIRCULATION  /  LENDING" wide onClose={onClose}><IssueForm prefill={record as { cadetId?: number; bookId?: number } | undefined} onFinished={(loans, cadetId) => { onClose(); openModal("receipt", { type: "issue", loans, cadetId }); }} /></ModalFrame>;
  if (name === "return") return <ModalFrame title="Process a return" eyebrow="CIRCULATION  /  CHECK-IN" onClose={onClose}><ReturnForm loan={record as Loan | undefined} onClose={onClose} /></ModalFrame>;
  if (name === "fine") return <ModalFrame title="Record fine payment" eyebrow="FINE MANAGEMENT" onClose={onClose}><FineForm initialLoan={record as Loan | undefined} onClose={onClose} /></ModalFrame>;
  if (name === "reservation") return <ModalFrame title="New reservation" eyebrow="RESERVATION QUEUE" onClose={onClose}><ReservationForm onClose={onClose} /></ModalFrame>;
  if (name === "profile") return <ModalFrame title="My profile" eyebrow="LIBRARIAN ACCOUNT" onClose={onClose}><ProfileForm onClose={onClose} /></ModalFrame>;
  if (name === "password") return <ModalFrame title="Change password" eyebrow="ACCOUNT SECURITY" onClose={onClose}><PasswordForm onClose={onClose} /></ModalFrame>;
  if (name === "import") return <ModalFrame title="Import books" eyebrow="COLLECTION TOOLS" wide onClose={onClose}><ImportForm onClose={onClose} /></ModalFrame>;
  if (name === "restore") return <ModalFrame title="Restore library backup" eyebrow="DATA SAFETY" onClose={onClose}><RestoreForm onClose={onClose} /></ModalFrame>;
  if (name === "offlineSetup") return <ModalFrame title="Download complete library" eyebrow="PRIVATE OFFLINE COPY" onClose={onClose}><OfflineSetupForm onClose={onClose} /></ModalFrame>;
  if (name === "receipt") return <ModalFrame title="Library receipt" eyebrow="OFFICIAL RECORD" onClose={onClose}><ReceiptView record={record as ReceiptRecord} onClose={onClose} /></ModalFrame>;
  return null;
}

export { IssueForm } from "@/components/transaction-forms";
