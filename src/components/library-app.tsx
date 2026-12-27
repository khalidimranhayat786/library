"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity, AlarmClock, AlertCircle, ArrowDownLeft, ArrowRight, ArrowUpRight, Bell, BookCopy, BookOpen, BookmarkCheck, ChartNoAxesCombined, CheckCircle2, ChevronDown, Clock3, DatabaseBackup, Eye, EyeOff, GraduationCap, History, Layers3, LayoutDashboard, LibraryBig, LockKeyhole, LogOut, Menu, Search, Settings2, ShieldCheck, Sparkles, UserCircle2, Users, X, WifiOff, Copy, Download, HardDriveDownload, type LucideIcon } from "lucide-react";
import { LibraryContext, type ActionResult, type ModalName, type View, type WorkspaceMode } from "@/components/app-context";
import { DashboardView } from "@/components/dashboard";
import { BooksView, CadetsView, CategoriesView, StaffView } from "@/components/catalog-views";
import { HistoryView, IssueView, OverdueView, ReservationsView, ReturnView } from "@/components/circulation-views";
import { BackupView, NotificationsView, ReportsView, SettingsView } from "@/components/insights-views";
import { ModalManager } from "@/components/forms";
import { Avatar, Button, ModalFrame } from "@/components/ui";
import type { Snapshot } from "@/lib/types";
import { formatDate, todayISO } from "@/lib/types";
import { apiFetch, clearFallbackSession, saveFallbackSession } from "@/lib/client-api";
import { AuthForm, AuthPage } from "@/components/auth-screen";
import { createDemoSnapshot } from "@/lib/demo-fixtures";
import { demoSessionActive, readDemoSnapshot, saveDemoSnapshot, setDemoSessionActive } from "@/lib/demo-store";
import { performDemoAction } from "@/lib/demo-actions";
import { performOfflineAction } from "@/lib/offline-actions";
import { createOfflineVault, exportOfflineBackup, offlineVaultInfo, saveOfflineVault, snapshotFromBackup, unlockOfflineVault, warmOfflineAssets, type FullBackup, type VaultMetadata, type VaultPayload } from "@/lib/offline-vault";
import { OfflineUnlockScreen } from "@/components/offline-vault-ui";

type NavItem = { key: View; label: string; icon: LucideIcon };
const navGroups: { title: string; items: NavItem[] }[] = [
  { title: "OVERVIEW", items: [{ key: "dashboard", label: "Dashboard", icon: LayoutDashboard }, { key: "books", label: "Book management", icon: LibraryBig }, { key: "cadets", label: "Cadet profiles", icon: GraduationCap }] },
  { title: "CIRCULATION", items: [{ key: "issue", label: "Issue books", icon: ArrowUpRight }, { key: "return", label: "Return books", icon: ArrowDownLeft }, { key: "history", label: "Borrowing history", icon: History }, { key: "overdue", label: "Overdue books", icon: AlarmClock }, { key: "reservations", label: "Reservations", icon: BookmarkCheck }] },
  { title: "ADMINISTRATION", items: [{ key: "categories", label: "Book categories", icon: Layers3 }, { key: "staff", label: "Librarian management", icon: Users }, { key: "reports", label: "Reports & analytics", icon: ChartNoAxesCombined }, { key: "notifications", label: "Notifications", icon: Bell }] },
  { title: "SYSTEM", items: [{ key: "settings", label: "Settings", icon: Settings2 }, { key: "backup", label: "Backup & restore", icon: DatabaseBackup }] },
];
const viewTitles = Object.fromEntries(navGroups.flatMap((group) => group.items.map((item) => [item.key, item.label]))) as Record<View, string>;
const writeModals: ModalName[] = ["book", "cadet", "category", "staff", "resetPassword", "issue", "return", "fine", "reservation", "profile", "password", "import", "restore"];

function SearchPopover({ snapshot, query, navigate, openModal, close }: { snapshot: Snapshot; query: string; navigate: (view: View) => void; openModal: (name: ModalName, record?: unknown) => void; close: () => void }) {
  const q = query.trim().toLowerCase();
  const { data } = snapshot;
  const books = data.books.filter((b) => `${b.title} ${b.author} ${b.code} ${b.isbn} ${data.categories.find((c) => c.id === b.categoryId)?.name}`.toLowerCase().includes(q)).slice(0, 4);
  const cadets = data.cadets.filter((c) => `${c.fullName} ${c.cadetId} ${c.className} ${c.batch}`.toLowerCase().includes(q)).slice(0, 4);
  const loans = data.loans.filter((l) => `${data.books.find((b) => b.id === l.bookId)?.title} ${data.cadets.find((c) => c.id === l.cadetId)?.fullName} ${l.status}`.toLowerCase().includes(q)).slice(0, 3);
  const staff = data.librarians.filter((l) => `${l.fullName} ${l.username} ${l.email}`.toLowerCase().includes(q)).slice(0, 2);
  const go = (view: View, detail?: unknown) => { close(); navigate(view); if (detail) openModal("cadetDetails", detail); };
  return <div className="search-popover"><div className="search-popover-top"><Search size={15} /> RESULTS FOR “{query}”</div>{books.length > 0 && <div className="search-group"><span>BOOKS</span>{books.map((book) => <button key={book.id} onClick={() => go("books")}><BookOpen size={17} /><span><strong>{book.title}</strong><small>{book.author} · {book.code}</small></span><ArrowRight size={14} /></button>)}</div>}{cadets.length > 0 && <div className="search-group"><span>CADETS</span>{cadets.map((cadet) => <button key={cadet.id} onClick={() => go("cadets", cadet)}><GraduationCap size={17} /><span><strong>{cadet.fullName}</strong><small>{cadet.cadetId} · Class {cadet.className}</small></span><ArrowRight size={14} /></button>)}</div>}{loans.length > 0 && <div className="search-group"><span>TRANSACTIONS</span>{loans.map((loan) => <button key={loan.id} onClick={() => go("history")}><History size={17} /><span><strong>{data.books.find((b) => b.id === loan.bookId)?.title}</strong><small>{data.cadets.find((c) => c.id === loan.cadetId)?.fullName} · {loan.status}</small></span><ArrowRight size={14} /></button>)}</div>}{staff.length > 0 && <div className="search-group"><span>LIBRARIANS</span>{staff.map((person) => <button key={person.id} onClick={() => go("staff")}><Users size={17} /><span><strong>{person.fullName}</strong><small>@{person.username} · {person.role}</small></span><ArrowRight size={14} /></button>)}</div>}{!books.length && !cadets.length && !loans.length && !staff.length && <div className="search-no-results">No matches found. Try a different search.</div>}<button className="search-popover-footer" onClick={() => go("books")}>Browse full collection <ArrowRight size={15} /></button></div>;
}

function PageContent({ view }: { view: View }) {
  switch (view) {
    case "dashboard": return <DashboardView />;
    case "books": return <BooksView />;
    case "cadets": return <CadetsView />;
    case "issue": return <IssueView />;
    case "return": return <ReturnView />;
    case "history": return <HistoryView />;
    case "overdue": return <OverdueView />;
    case "reservations": return <ReservationsView />;
    case "categories": return <CategoriesView />;
    case "staff": return <StaffView />;
    case "reports": return <ReportsView />;
    case "notifications": return <NotificationsView />;
    case "settings": return <SettingsView />;
    case "backup": return <BackupView />;
  }
}

export default function LibraryApp() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [demoActive, setDemoActive] = useState(false);
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>("server");
  const [offlineInfo, setOfflineInfo] = useState<VaultMetadata | null>(null);
  const [showOfflineUnlock, setShowOfflineUnlock] = useState(false);
  const offlineKeyRef = useRef<CryptoKey | null>(null);
  const offlineSaltRef = useRef<Uint8Array | null>(null);
  const offlinePayloadRef = useRef<VaultPayload | null>(null);
  const offlineSavedAtRef = useRef<string | undefined>(undefined);
  const [error, setError] = useState("");
  const [authRequired, setAuthRequired] = useState(false);
  const [firstAccount, setFirstAccount] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [view, setView] = useState<View>("dashboard");
  const [modal, setModal] = useState<ModalName>(null);
  const [modalRecord, setModalRecord] = useState<unknown>(undefined);
  const [modalKey, setModalKey] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState("");
  const [clock, setClock] = useState<Date | null>(null);
  const [offlineUrl, setOfflineUrl] = useState("");
  const [toast, setToast] = useState<{ message: string; error: boolean } | null>(null);
  useEffect(() => { setClock(new Date()); const timer = setInterval(() => setClock(new Date()), 30000); return () => clearInterval(timer); }, []);
  useEffect(() => { if (["127.0.0.1", "localhost"].includes(window.location.hostname)) setOfflineUrl(window.location.origin); }, []);
  useEffect(() => { const shortcut = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); document.querySelector<HTMLInputElement>('input[aria-label="Search all library records"]')?.focus(); setSearchOpen(true); } }; window.addEventListener("keydown", shortcut); return () => window.removeEventListener("keydown", shortcut); }, []);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(null), 4500); return () => clearTimeout(timer); }, [toast]);
  const notify = useCallback((message: string, isError = false) => setToast({ message, error: isError }), []);
  const copyOfflineLink = useCallback(async () => {
    if (!offlineUrl) return;
    try { await navigator.clipboard.writeText(offlineUrl); notify(`Offline link copied: ${offlineUrl}`); }
    catch { notify(`Offline website link: ${offlineUrl}`); }
  }, [offlineUrl, notify]);
  const enterDemo = useCallback(async () => {
    const stored = await readDemoSnapshot();
    const demo = stored ?? createDemoSnapshot();
    if (!stored) await saveDemoSnapshot(demo);
    offlineKeyRef.current = null; offlinePayloadRef.current = null;
    if (new URLSearchParams(window.location.search).get("offline") === "1") window.history.replaceState(null, "", "/?demo=1");
    setWorkspaceMode("demo"); setShowOfflineUnlock(false);
    setDemoSessionActive(true);
    setDemoActive(true);
    setSnapshot(demo);
    setAuthRequired(false);
    setAuthOpen(false);
    setAuthMode("login");
    setModal(null);
    setError("");
    setLoading(false);
    setView("dashboard");
    notify("Demo account opened. Changes stay in this browser, separate from your real library.");
  }, [notify]);
  const refresh = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      if (offlineKeyRef.current && offlinePayloadRef.current) {
        setSnapshot(offlinePayloadRef.current.snapshot); setWorkspaceMode("offline"); setShowOfflineUnlock(false); setAuthRequired(false); setError("");
        return true;
      }
      if (demoSessionActive()) {
        const stored = await readDemoSnapshot();
        const demo = stored ?? createDemoSnapshot();
        if (!stored) await saveDemoSnapshot(demo);
        setSnapshot(demo); setDemoActive(true); setWorkspaceMode("demo"); setAuthRequired(false); setError("");
        return true;
      }
      const response = await apiFetch("/api/library", { cache: "no-store", signal: AbortSignal.timeout(15000) });
      if (response.status === 401) { setFirstAccount(false); setAuthRequired(true); setSnapshot(null); setError(""); return false; }
      const result = await response.json() as Snapshot & { error?: string };
      if (!response.ok) throw new Error(result.error || "Unable to load the library.");
      setSnapshot(result); setDemoActive(false); setWorkspaceMode("server"); setFirstAccount(result.setupRequired); setAuthRequired(false); setError("");
      return true;
    } catch (err) { setError((err as Error).message); return false; }
    finally { setLoading(false); }
  }, []);
  const openOfflineVault = useCallback(async () => {
    const info = await offlineVaultInfo();
    setOfflineInfo(info); setShowOfflineUnlock(true); setSnapshot(null); setAuthRequired(false); setAuthOpen(false); setLoading(false); setError("");
    window.history.replaceState(null, "", "/?offline=1");
  }, []);
  const unlockOffline = useCallback(async (passphrase: string) => {
    const { payload, key, salt, metadata } = await unlockOfflineVault(passphrase);
    offlineKeyRef.current = key; offlineSaltRef.current = salt; offlinePayloadRef.current = payload;
    offlineSavedAtRef.current = metadata.savedAt;
    setOfflineInfo(metadata); setWorkspaceMode("offline"); setSnapshot(payload.snapshot); setShowOfflineUnlock(false);
    setAuthRequired(false); setAuthOpen(false); setError(""); setLoading(false); setView("dashboard");
    notify("Complete library unlocked. Changes are encrypted and saved on this device.");
  }, [notify]);
  const prepareOffline = useCallback(async (passphrase: string) => {
    if (workspaceMode !== "server" || snapshot?.me?.role !== "admin") throw new Error("Sign in as administrator while online to download the complete library.");
    if (offlineInfo?.unsynced && !window.confirm(`This device has ${offlineInfo.unsynced} locally changed records. Export an offline backup before replacing this copy. Replace it anyway?`)) throw new Error("Download cancelled. Your existing offline copy is unchanged.");
    await warmOfflineAssets();
    const response = await apiFetch("/api/backup", { cache: "no-store", signal: AbortSignal.timeout(30000) });
    if (!response.ok) {
      const reason = await response.json().catch(() => ({})) as { error?: string };
      throw new Error(reason.error || "Could not download your library backup. Check the connection and try again.");
    }
    const backup = await response.json() as FullBackup;
    const savedSnapshot = snapshotFromBackup(backup, snapshot.me);
    const payload: VaultPayload = { snapshot: savedSnapshot, backup, unsynced: 0 };
    const { key, salt, metadata } = await createOfflineVault(passphrase, payload);
    offlineKeyRef.current = key; offlineSaltRef.current = salt; offlinePayloadRef.current = payload; offlineSavedAtRef.current = metadata.savedAt;
    setOfflineInfo(metadata); setWorkspaceMode("offline"); setSnapshot(savedSnapshot); setShowOfflineUnlock(false);
    setAuthRequired(false); setAuthOpen(false); setError(""); setView("dashboard"); setModal(null);
    window.history.replaceState(null, "", "/?offline=1");
    notify(`Complete library saved offline: ${metadata.books} books and ${metadata.cadets} cadets. No internet is needed to keep working.`);
  }, [snapshot, workspaceMode, offlineInfo, notify]);
  const returnOnline = useCallback(async () => {
    offlineKeyRef.current = null; offlineSaltRef.current = null; offlinePayloadRef.current = null;
    setWorkspaceMode("server"); setShowOfflineUnlock(false); setSnapshot(null); setAuthRequired(false);
    window.history.replaceState(null, "", "/");
    await refresh(true);
  }, [refresh]);
  useEffect(() => { void offlineVaultInfo().then(setOfflineInfo); }, []);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("offline") === "1") { void openOfflineVault(); return; }
    if (params.get("demo") === "1" && !demoSessionActive()) { void enterDemo(); return; }
    void refresh(true);
  }, [enterDemo, openOfflineVault, refresh]);
  const openAuth = useCallback((mode?: "login" | "register") => { setAuthMode(mode || (snapshot?.setupRequired ? "register" : "login")); setAuthOpen(true); setModal(null); setProfileOpen(false); }, [snapshot]);
  const navigate = useCallback((next: View) => { setView(next); setSidebarOpen(false); setGlobalQuery(""); setSearchOpen(false); setProfileOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); }, []);
  const openModal = useCallback((name: ModalName, record?: unknown) => {
    if (name === "offlineSetup" && (workspaceMode !== "server" || snapshot?.me?.role !== "admin")) { notify("Sign in as administrator while online to prepare a full offline library."); return; }
    if (workspaceMode === "offline" && name && ["restore", "password"].includes(name)) { notify("Export your offline changes first. Restore backups and change your own password while online."); return; }
    if (snapshot?.me?.role === "demo" && name && ["staff", "resetPassword", "restore", "password"].includes(name)) {
      notify("This account feature is reserved for real librarians. Demo books and lending are available to explore.");
      return;
    }
    if (name && writeModals.includes(name) && !snapshot?.me) { openAuth(snapshot?.setupRequired ? "register" : "login"); return; }
    setModalRecord(record); setModal(name); setModalKey((key) => key + 1); setProfileOpen(false);
  }, [snapshot, workspaceMode, openAuth, notify]);
  const action = useCallback(async (name: string, payload: Record<string, unknown> = {}): Promise<ActionResult> => {
    if (workspaceMode === "offline" && offlinePayloadRef.current && offlineKeyRef.current && offlineSaltRef.current) {
      try {
        const { payload: updated, result } = await performOfflineAction(offlinePayloadRef.current, name, payload);
        const metadata = await saveOfflineVault(updated, offlineKeyRef.current, offlineSaltRef.current, offlineSavedAtRef.current);
        offlinePayloadRef.current = updated; setSnapshot(updated.snapshot); setOfflineInfo(metadata);
        if (result.message) notify(String(result.message));
        return result;
      } catch (reason) { notify((reason as Error).message || "Offline change was not saved.", true); return null; }
    }
    if (demoActive && snapshot?.me?.role === "demo") {
      try {
        const { snapshot: updated, result } = performDemoAction(snapshot, name, payload);
        setSnapshot(updated);
        const persisted = await saveDemoSnapshot(updated);
        if (!persisted) notify("Change saved for this tab, but your browser blocked permanent demo storage.", true);
        else if (result.message) notify(String(result.message));
        return result;
      } catch (reason) { notify((reason as Error).message, true); return null; }
    }
    if (!snapshot?.me) { openAuth(snapshot?.setupRequired ? "register" : "login"); return null; }
    try {
      const response = await apiFetch("/api/library", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: name, ...payload }) });
      const result = await response.json() as Record<string, unknown>;
      if (!response.ok) throw new Error(String(result.error || "Request failed."));
      await refresh();
      if (result.message) notify(String(result.message));
      return result;
    } catch (err) { notify((err as Error).message, true); return null; }
  }, [snapshot, demoActive, workspaceMode, openAuth, refresh, notify]);
  const signOut = useCallback(async () => {
    if (workspaceMode === "offline") {
      offlineKeyRef.current = null; offlineSaltRef.current = null; offlinePayloadRef.current = null;
      setWorkspaceMode("server"); setSnapshot(null); setShowOfflineUnlock(true); setAuthRequired(false);
      setAuthOpen(false); setModal(null); setProfileOpen(false); setView("dashboard");
      window.history.replaceState(null, "", "/?offline=1");
      notify("Offline library locked. Your encrypted changes are saved on this device.");
      return;
    }
    if (demoActive) {
      setDemoSessionActive(false); setDemoActive(false);
      if (new URLSearchParams(window.location.search).get("demo") === "1") window.history.replaceState(null, "", window.location.pathname);
      try {
        const response = await fetch("/api/auth", { cache: "no-store", credentials: "same-origin" });
        const status = await response.json() as { setupRequired?: boolean };
        setFirstAccount(Boolean(status.setupRequired));
      } catch { setFirstAccount(false); }
      setSnapshot(null); setAuthRequired(true);
      setAuthOpen(false); setAuthMode("login"); setModal(null); setProfileOpen(false); setView("dashboard");
      notify("Exited demo. Your local demo records are saved separately.");
      return;
    }
    try { await apiFetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "logout" }) }); }
    catch { /* Session will expire independently. */ }
    clearFallbackSession(); setSnapshot(null); setAuthRequired(true); setAuthOpen(false); setAuthMode("login");
    setModal(null); setProfileOpen(false); setView("dashboard"); notify("You have signed out.");
  }, [demoActive, workspaceMode, notify]);
  const downloadBackup = useCallback(async () => {
    if (workspaceMode === "offline" && offlinePayloadRef.current) {
      const full = exportOfflineBackup(offlinePayloadRef.current);
      const url = URL.createObjectURL(new Blob([JSON.stringify(full, null, 2)], { type: "application/json" }));
      const link = document.createElement("a"); link.href = url; link.download = `mcs-offline-backup-${todayISO()}.json`;
      document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 3000);
      notify("Complete offline backup exported. Restore it online only after reviewing any newer online changes.");
      return;
    }
    if (demoActive && snapshot?.me?.role === "demo") {
      const content = JSON.stringify({ format: "mcs-demo-backup", version: 1, exportedAt: new Date().toISOString(), data: snapshot.data }, null, 2);
      const url = URL.createObjectURL(new Blob([content], { type: "application/json" }));
      const link = document.createElement("a"); link.href = url; link.download = `mcs-demo-backup-${todayISO()}.json`;
      document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 3000);
      notify("Demo data exported. Your real library was not accessed.");
      return;
    }
    if (!snapshot?.me) { openAuth(); return; }
    try { const response = await apiFetch("/api/backup"); if (!response.ok) { const result = await response.json(); throw new Error(result.error); } const blob = await response.blob(); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = `mcs-library-backup-${todayISO()}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 3000); notify("Full backup downloaded. Store it in a safe place."); } catch (err) { notify((err as Error).message, true); }
  }, [snapshot, demoActive, workspaceMode, openAuth, notify]);
  const onAuthSuccess = useCallback(async (sessionToken: string, accountId: number) => {
    if (!saveFallbackSession(sessionToken)) throw new Error("Your browser could not save this sign-in. Please try again.");
    setDemoSessionActive(false);
    setDemoActive(false);
    if (!await refresh()) throw new Error("Your account was verified, but the library could not load. Please retry or open the site directly in a new tab.");
    setAuthMode("login");
    setAuthOpen(false);
    // Cookie storage is optional in embedded browsers. Check it only after
    // the account has opened, and never replace this session with an old one.
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    void fetch("/api/auth", { cache: "no-store", credentials: "same-origin", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const result = await response.json() as { user?: { id: number } };
        if (result.user?.id === accountId) clearFallbackSession(sessionToken);
      })
      .catch(() => undefined)
      .finally(() => clearTimeout(timeout));
  }, [refresh]);
  const pendingCount = useMemo(() => snapshot ? snapshot.data.loans.filter((l) => l.status === "issued" && l.dueDate < todayISO()).length + snapshot.data.librarians.filter((l) => l.status === "pending").length : 0, [snapshot]);
  const context = useMemo(() => snapshot ? ({ snapshot, workspaceMode, offlineInfo, view, navigate, openModal, action, refresh: async () => { await refresh(); }, openAuth, exploreDemo: enterDemo, prepareOffline, openOfflineVault, signOut, downloadBackup, globalQuery, setGlobalQuery, notify }) : null, [snapshot, workspaceMode, offlineInfo, view, navigate, openModal, action, refresh, openAuth, enterDemo, prepareOffline, openOfflineVault, signOut, downloadBackup, globalQuery, notify]);

  if (loading) return <div className="loading-screen"><img src="/images/mcs-crest.png" alt="Military College Sui crest" /><div className="loading-line" /><h2>Mudasir Riaz Library</h2><p>Preparing your workspace...</p></div>;
  if (error && !snapshot && !authRequired) return <div className="loading-screen error-screen"><AlertCircle size={36} /><h2>Unable to open the library</h2><p>{error}</p><div className="offline-error-actions">{offlineInfo && <Button icon={HardDriveDownload} onClick={() => openOfflineVault()}>Open saved offline library</Button>}<Button icon={Sparkles} onClick={() => enterDemo()}>Explore demo account</Button><Button variant="secondary" onClick={() => refresh(true)}>Try again</Button></div><p className="offline-help">For real records offline, run the Windows app and open http://127.0.0.1:17711.</p></div>;
  if (showOfflineUnlock) return <OfflineUnlockScreen info={offlineInfo} onUnlock={unlockOffline} onDemo={enterDemo} onOnline={returnOnline} />;
  if (authRequired || !snapshot || !context) return <><AuthPage mode={authMode} setMode={setAuthMode} onSuccess={onAuthSuccess} onDemo={enterDemo} first={firstAccount} notify={notify} />{toast && <div className={`toast ${toast.error ? "toast-error" : ""}`}>{toast.error ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}{toast.message}<button onClick={() => setToast(null)} aria-label="Dismiss notification"><X size={15} /></button></div>}</>;
  const { data, me } = snapshot;
  const timeString = clock?.toLocaleTimeString("en-PK", { hour: "2-digit", minute: "2-digit", hour12: true }) || "--:--";
  const dateString = clock?.toLocaleDateString("en-PK", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) || "Today";
  return <LibraryContext.Provider value={context}><div className="app-shell"><aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}><div className="sidebar-brand"><div className="sidebar-logo"><img src={data.settings.logo || "/images/mcs-crest.png"} alt="Military College Sui crest" /></div><div><strong>MUDASIR RIAZ</strong><span>LIBRARY SYSTEM</span></div><button className="mobile-sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Close menu"><X size={19} /></button></div><div className="sidebar-institution">MILITARY COLLEGE SUI <span>•</span> BALOCHISTAN</div><nav className="sidebar-nav" aria-label="Main navigation">{navGroups.map((group) => <div className="nav-group" key={group.title}><div className="nav-group-label">{group.title}</div>{group.items.map(({ key, label, icon: Icon }) => <button type="button" key={key} className={`nav-item ${view === key ? "active" : ""}`} onClick={() => navigate(key)}><Icon size={18} strokeWidth={1.8} /><span>{label}</span>{key === "overdue" && data.loans.some((l) => l.status === "issued" && l.dueDate < todayISO()) && <i className="nav-count">{data.loans.filter((l) => l.status === "issued" && l.dueDate < todayISO()).length}</i>}{key === "notifications" && pendingCount > 0 && <i className="nav-notification-dot" />}</button>)}</div>)}</nav><div className="sidebar-bottom"><div className="sidebar-quote"><span>✦</span><p>Knowledge, Discipline<br />&amp; Excellence.</p><small>THE MCSB WAY</small></div>{me ? <button className="sidebar-user" onClick={() => openModal("profile")}><Avatar name={me.fullName} src={me.photo} size="sm" /><span><strong>{me.fullName}</strong><small>{workspaceMode === "offline" ? "Full offline copy" : me.role === "admin" ? "Administrator" : me.role === "demo" ? "Demo workspace" : "Librarian"}</small></span><ChevronDown size={15} /></button> : <button className="sidebar-user" onClick={() => openAuth("register")}><span className="sidebar-guest-icon"><UserCircle2 size={22} /></span><span><strong>Demo explorer</strong><small>Create an account</small></span><ArrowRight size={15} /></button>}{me && <button className="sidebar-logout" onClick={signOut}><LogOut size={16} /> {workspaceMode === "offline" ? "Lock offline library" : demoActive ? "Exit demo" : "Log out"}</button>}</div></aside>{sidebarOpen && <button className="sidebar-scrim" aria-label="Close menu" onClick={() => setSidebarOpen(false)} />}
    <div className="main-column"><header className="topbar"><div className="topbar-left"><button className="mobile-menu" aria-label="Open menu" onClick={() => setSidebarOpen(true)}><Menu size={22} /></button><div className="breadcrumb"><span>Library workspace</span><span className="breadcrumb-chevron">/</span><strong>{viewTitles[view]}</strong></div></div><div className="topbar-search-wrap"><div className="topbar-search"><Search size={18} /><input aria-label="Search all library records" placeholder="Search books, cadets, transactions..." value={globalQuery} onChange={(e) => { setGlobalQuery(e.target.value); setSearchOpen(true); }} onFocus={() => setSearchOpen(true)} onKeyDown={(e) => { if (e.key === "Escape") setSearchOpen(false); }} />{globalQuery ? <button onClick={() => { setGlobalQuery(""); setSearchOpen(false); }} aria-label="Clear search"><X size={15} /></button> : <kbd>Ctrl K</kbd>}</div>{searchOpen && globalQuery.trim() && <SearchPopover snapshot={snapshot} query={globalQuery} navigate={navigate} openModal={openModal} close={() => setSearchOpen(false)} />}</div><div className="topbar-right">{workspaceMode === "offline" ? <button type="button" className="topbar-offline-link" onClick={() => downloadBackup()} title="Export offline library changes"><WifiOff size={15} /><span>Full library offline<small>{offlineInfo?.unsynced ?? 0} local changes</small></span></button> : offlineUrl ? <button type="button" className="topbar-offline-link" onClick={copyOfflineLink} title={`Copy offline website link: ${offlineUrl}`}><WifiOff size={15} /><span>Offline website<small>{offlineUrl}</small></span><Copy size={13} /></button> : me?.role === "admin" ? <button type="button" className="topbar-offline-link download" onClick={() => openModal("offlineSetup")} title="Download complete library for offline use"><Download size={15} /><span>Save full library<small>Use offline on this PC</small></span></button> : <a className="topbar-offline-link download" href="/downloads/Mudasir-Riaz-Library-Windows-Portable.zip" download title="Download the offline Windows edition"><Download size={15} /><span>Run offline<small>Windows edition</small></span></a>}<div className="topbar-date"><Clock3 size={16} /><span>{dateString}<small>{timeString}</small></span></div><button className="topbar-bell" title="Notifications" aria-label="Open notifications" onClick={() => navigate("notifications")}><Bell size={20} />{pendingCount > 0 && <i />}</button><div className="profile-menu-wrap"><button className="topbar-profile" onClick={() => me ? setProfileOpen(!profileOpen) : openAuth()}><Avatar name={me?.fullName || "Guest"} src={me?.photo} size="sm" /><span><strong>{me?.fullName?.split(" ")[0] || "Guest"}</strong><small>{me?.role === "admin" ? "Admin" : me?.role === "demo" ? "Demo" : me ? "Librarian" : "Guest"}</small></span><ChevronDown size={14} /></button>{profileOpen && <div className="profile-dropdown"><div><strong>{me?.fullName}</strong><small>{me?.email}</small></div><button onClick={() => openModal("profile")}><UserCircle2 size={16} /> My profile</button><button onClick={() => openModal("password")}><LockKeyhole size={16} /> Change password</button><button onClick={() => navigate("settings")}><Settings2 size={16} /> Settings</button><button className="dropdown-logout" onClick={signOut}><LogOut size={16} /> Sign out</button></div>}</div></div></header><main className="main-content">{workspaceMode === "offline" && <div className="offline-workspace-banner"><WifiOff size={20} /><div><strong>Complete library · offline workspace</strong>All records and changes are encrypted on this device. They do not sync automatically with the online library.</div><button onClick={() => downloadBackup()}>Export offline changes</button></div>}<PageContent view={view} /><footer className="app-footer"><span>© {new Date().getFullYear()} {data.settings.libraryName} · {data.settings.institution}</span><span>{data.settings.tagline}</span></footer></main></div></div>
    <ModalManager key={modalKey} name={modal} record={modalRecord} onClose={() => setModal(null)} />{authOpen && <ModalFrame title={authMode === "register" ? "Librarian registration" : "Librarian sign in"} eyebrow="SECURE ACCESS" onClose={() => setAuthOpen(false)}><AuthForm mode={authMode} setMode={setAuthMode} onSuccess={onAuthSuccess} onDemo={enterDemo} first={snapshot.setupRequired} notify={notify} /></ModalFrame>}{toast && <div className={`toast ${toast.error ? "toast-error" : ""}`}>{toast.error ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}{toast.message}<button onClick={() => setToast(null)} aria-label="Dismiss notification"><X size={15} /></button></div>}
  </LibraryContext.Provider>;
}
