"use client";

import { useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertCircle, ArrowDownLeft, ArrowUpRight, BookCopy, BookOpen, CalendarDays, Clock3, FileBarChart2, GraduationCap, Plus, RotateCcw, Sparkles, Users, Wallet } from "lucide-react";
import { useLibrary } from "@/components/app-context";
import { Avatar, BookCover, Button, CardHeading, EmptyState, LinkButton, PageIntro, StatCard, StatusPill } from "@/components/ui";
import { availableCopies, daysBetween, formatDate, money, shiftDate, todayISO } from "@/lib/types";

function since(value: string) {
  const diff = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 60000));
  if (diff < 60) return `${diff || 1} min ago`;
  if (diff < 1440) return `${Math.floor(diff / 60)} hr ago`;
  return formatDate(value, { day: "numeric", month: "short" });
}
const activityIcon = (type: string) => type === "return" ? ArrowDownLeft : type === "issue" ? ArrowUpRight : type === "alert" ? AlertCircle : type === "cadet" ? GraduationCap : type === "fine" ? Wallet : BookOpen;

export function DashboardView() {
  const { snapshot, navigate, openModal, openAuth, exploreDemo, signOut } = useLibrary();
  const { data, me, setupRequired, demoMode } = snapshot;
  const [period, setPeriod] = useState<7 | 30>(7);
  const now = todayISO();
  const activeBooks = data.books.filter((b) => !b.archived);
  const totalCopies = activeBooks.reduce((sum, b) => sum + b.totalCopies, 0);
  const available = activeBooks.reduce((sum, b) => sum + availableCopies(b, data), 0);
  const issued = data.loans.filter((l) => l.status === "issued");
  const overdue = issued.filter((l) => l.dueDate < now);
  const returnedToday = data.loans.filter((l) => l.returnedAt === now && l.status !== "issued").length;
  const activeBorrowers = new Set(issued.map((l) => l.cadetId)).size;
  const losses = activeBooks.reduce((sum, b) => sum + b.lostCopies + b.damagedCopies, 0);
  const outstanding = data.loans.reduce((sum, l) => sum + Math.max(0, l.fineAmount - l.finePaid), 0);
  const chart = useMemo(() => Array.from({ length: period }, (_, i) => {
    const date = shiftDate(now, i - period + 1);
    return { date: formatDate(date, { day: "numeric", month: "short" }), issued: data.loans.filter((l) => l.issueDate === date).length,
      returned: data.loans.filter((l) => l.returnedAt === date).length };
  }), [data.loans, now, period]);
  const recent = data.loans.slice(0, 5);

  return <div className="view-animate">
    <PageIntro eyebrow="MILITARY COLLEGE SUI  /  LIBRARY OPERATIONS" title="Library overview" description="A clear view of everything happening in your library today."
      action={<Button icon={Plus} onClick={() => openModal("book")}>Add new book</Button>} />

    {demoMode && <div className={`demo-banner ${me?.role === "demo" ? "demo-active" : ""}`}><span className="demo-banner-icon"><Sparkles size={17} /></span><div><strong>{me?.role === "demo" ? "Demo account · isolated workspace" : "Demonstration data"}</strong><span> {me?.role === "demo" ? "Explore freely. Changes are saved in this browser only and never affect the real library." : setupRequired ? "Sample records are read-only until you create the first administrator account." : "Sample records are labelled. Remove them when you are ready to go live."}</span></div>{setupRequired && !me && <button className="demo-try-button" onClick={() => exploreDemo()}>Try interactive demo <Sparkles size={14} /></button>}<button onClick={() => me?.role === "demo" ? signOut() : setupRequired ? openAuth("register") : navigate("backup")}>{me?.role === "demo" ? "Exit demo" : setupRequired ? "Create admin account" : "Manage samples"} <ArrowUpRight size={15} /></button></div>}

    <div className="hero-banner"><div className="hero-overlay" /><div className="hero-content"><span className="hero-eyebrow"><span className="hero-eyebrow-line" /> KNOWLEDGE • DISCIPLINE • EXCELLENCE</span><h2>Every book opens<br /><em>a new frontier.</em></h2><p>Thoughtfully manage the collection that helps shape tomorrow&apos;s leaders.</p><div className="hero-actions"><Button variant="gold" icon={ArrowUpRight} onClick={() => openModal("issue")}>Issue a book</Button><button className="hero-secondary" onClick={() => navigate("books")}>Explore collection <ArrowUpRight size={16} /></button></div></div><div className="hero-floating"><span className="hero-floating-icon"><BookOpen size={18} /></span><div><span>THE COLLECTION</span><strong>{totalCopies.toLocaleString()} <small>copies</small></strong></div></div></div>

    <div className="section-title-row"><div><h2>At a glance</h2><p>Real-time library statistics</p></div><span className="live-pill"><span /> LIVE OVERVIEW</span></div>
    <div className="stats-grid">
      <StatCard label="Total books" value={totalCopies} hint={`${activeBooks.length} titles in collection`} icon={BookCopy} tone="blue" onClick={() => navigate("books")} />
      <StatCard label="Available books" value={available} hint="Ready for the next reader" icon={BookOpen} tone="green" onClick={() => navigate("books")} />
      <StatCard label="Issued books" value={issued.length} hint={`${activeBorrowers} active borrowers`} icon={ArrowUpRight} tone="gold" onClick={() => navigate("history")} />
      <StatCard label="Overdue books" value={overdue.length} hint={overdue.length ? "Need your attention" : "All on schedule"} icon={Clock3} tone="red" onClick={() => navigate("overdue")} />
    </div>

    <div className="dashboard-main-grid">
      <div className="panel chart-panel"><CardHeading title="Circulation overview" subtitle="Books moving through your library" action={<div className="chart-switch"><button className={period === 7 ? "active" : ""} onClick={() => setPeriod(7)}>7 days</button><button className={period === 30 ? "active" : ""} onClick={() => setPeriod(30)}>30 days</button></div>} /><div className="chart-legend"><span><i className="legend-issued" /> Books issued</span><span><i className="legend-returned" /> Books returned</span></div><div className="chart-wrap"><ResponsiveContainer width="100%" height={216}><AreaChart data={chart} margin={{ top: 12, right: 10, left: -24, bottom: 0 }}><defs><linearGradient id="issuedGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#315bc1" stopOpacity={0.24} /><stop offset="100%" stopColor="#315bc1" stopOpacity={0} /></linearGradient><linearGradient id="returnedGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#c8a05a" stopOpacity={0.18} /><stop offset="100%" stopColor="#c8a05a" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#edf0f5" vertical={false} strokeDasharray="3 3" /><XAxis dataKey="date" tick={{ fontSize: 11, fill: "#8a98ae" }} axisLine={false} tickLine={false} interval={period === 30 ? 5 : 0} dy={9} /><YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#8a98ae" }} axisLine={false} tickLine={false} /><Tooltip contentStyle={{ border: "1px solid #e9edf4", borderRadius: 12, boxShadow: "0 12px 30px #0c214020", fontSize: 12 }} /><Area type="monotone" dataKey="issued" name="Issued" stroke="#315bc1" strokeWidth={2.5} fill="url(#issuedGradient)" /><Area type="monotone" dataKey="returned" name="Returned" stroke="#c7a15e" strokeWidth={2.5} fill="url(#returnedGradient)" /></AreaChart></ResponsiveContainer></div></div>
      <div className="panel activity-panel"><CardHeading title="Recent activity" subtitle="The latest from your library" action={<button className="small-text-link" onClick={() => navigate("notifications")}>View all <ArrowUpRight size={14} /></button>} /><div className="activity-list">{data.activities.slice(0, 5).map((item) => { const Icon = activityIcon(item.type); return <div className="activity-item" key={item.id}><div className={`activity-icon activity-${item.type}`}><Icon size={16} /></div><div><p>{item.message}</p><span>{since(item.createdAt)} {item.isDemo && <b>· DEMO</b>}</span></div></div>; })}{!data.activities.length && <EmptyState title="No activity yet" description="Transactions will appear here." />}</div></div>
    </div>

    <div className="dashboard-shortcuts"><div><span className="shortcut-label">QUICK ACTIONS</span><h3>Keep things moving.</h3></div><div className="shortcut-buttons"><button onClick={() => openModal("issue")}><span className="shortcut-icon shortcut-blue"><ArrowUpRight size={18} /></span> Issue book <ArrowUpRight size={14} /></button><button onClick={() => navigate("return")}><span className="shortcut-icon shortcut-green"><RotateCcw size={18} /></span> Return book <ArrowUpRight size={14} /></button><button onClick={() => openModal("cadet")}><span className="shortcut-icon shortcut-gold"><GraduationCap size={18} /></span> Register cadet <ArrowUpRight size={14} /></button><button onClick={() => navigate("reports")}><span className="shortcut-icon shortcut-violet"><FileBarChart2 size={18} /></span> View reports <ArrowUpRight size={14} /></button></div></div>

    <div className="dashboard-lower-grid">
      <div className="panel transactions-panel"><CardHeading title="Recent transactions" subtitle="A snapshot of the latest book movements" action={<button className="small-text-link" onClick={() => navigate("history")}>View history <ArrowUpRight size={14} /></button>} /><div className="table-scroll"><table className="data-table compact-table"><thead><tr><th>BOOK</th><th>CADET</th><th>DATE</th><th>STATUS</th></tr></thead><tbody>{recent.map((loan) => { const book = data.books.find((b) => b.id === loan.bookId); const cadet = data.cadets.find((c) => c.id === loan.cadetId); const status = loan.status === "issued" && loan.dueDate < now ? "overdue" : loan.status; return <tr key={loan.id}><td><div className="table-book"><BookCover title={book?.title ?? "Book"} id={book?.id} cover={book?.cover} size="xs" /><div><strong>{book?.title ?? "Unknown book"}</strong><span>{book?.code}</span></div></div></td><td><div className="table-person"><Avatar name={cadet?.fullName ?? "Cadet"} src={cadet?.photo} size="xs" />{cadet?.fullName ?? "—"}</div></td><td className="muted-cell">{formatDate(loan.returnedAt || loan.issueDate, { day: "numeric", month: "short" })}</td><td><StatusPill status={status} /></td></tr>; })}</tbody></table>{!recent.length && <EmptyState title="No transactions yet" description="Issue your first book to get started." />}</div></div>
      <div className="dashboard-side-stack"><div className="panel attention-panel"><CardHeading title="Needs attention" subtitle="Stay ahead of due dates" action={<span className="attention-count">{overdue.length}</span>} />{overdue.length ? <div className="attention-list">{overdue.slice(0, 3).map((loan) => { const book = data.books.find((b) => b.id === loan.bookId); const cadet = data.cadets.find((c) => c.id === loan.cadetId); return <div className="attention-item" key={loan.id}><div className="attention-alert"><AlertCircle size={17} /></div><div><strong>{book?.title}</strong><span>{cadet?.fullName} · {daysBetween(loan.dueDate, now)} days overdue</span></div></div>; })}</div> : <div className="all-clear"><span>✓</span> All borrowed books are on time.</div>}<div className="attention-footer"><span>Outstanding fines <strong>{money(outstanding)}</strong></span><LinkButton onClick={() => navigate("overdue")}>View overdue</LinkButton></div></div><div className="campus-card"><img src="/images/cadets-clubs.jpg" alt="Cadets at Military College Sui, from the official college website" /><div><span><CalendarDays size={13} /> CAMPUS LIFE</span><strong>Built for curious minds.</strong><small>Military College Sui, Balochistan</small></div></div></div>
    </div>
    <div className="dashboard-bottom-stats"><div><GraduationCap size={17} /><strong>{data.cadets.filter((c) => c.status === "active").length}</strong><span>Registered cadets</span></div><div><Users size={17} /><strong>{activeBorrowers}</strong><span>Active borrowers</span></div><div><RotateCcw size={17} /><strong>{returnedToday}</strong><span>Returned today</span></div><div><AlertCircle size={17} /><strong>{losses}</strong><span>Lost & damaged</span></div><div><Users size={17} /><strong>{data.librarians.filter((l) => l.status === "active").length}</strong><span>Active librarians</span></div></div>
    {!me && <div className="guest-note">You are exploring read-only demonstration data. <button onClick={() => openAuth("register")}>Create your librarian account to begin.</button></div>}
  </div>;
}
