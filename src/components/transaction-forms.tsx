"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, ArrowUpRight, BookOpen, CalendarDays, Check, Clock3, CreditCard, GraduationCap, Plus, Printer, RotateCcw, Search, X } from "lucide-react";
import { useLibrary } from "@/components/app-context";
import { Avatar, BookCover, Button, EmptyState, Field, StatusPill } from "@/components/ui";
import type { Cadet, FinePayment, Loan } from "@/lib/types";
import { availableCopies, daysBetween, formatDate, money, shiftDate, todayISO } from "@/lib/types";

export function IssueForm({ embedded = false, onFinished, prefill }: { embedded?: boolean; onFinished: (loans: Loan[], cadetId?: number) => void; prefill?: { cadetId?: number; bookId?: number } }) {
  const { snapshot, action } = useLibrary();
  const { data } = snapshot;
  const [cadetId, setCadetId] = useState(String(prefill?.cadetId ?? ""));
  const [bookIds, setBookIds] = useState<number[]>(prefill?.bookId ? [prefill.bookId] : []);
  const [bookQuery, setBookQuery] = useState("");
  const [cadetQuery, setCadetQuery] = useState("");
  const [issueDate, setIssueDate] = useState(todayISO());
  const [dueDate, setDueDate] = useState(shiftDate(todayISO(), data.settings.borrowingDays));
  const cadet = data.cadets.find((c) => c.id === Number(cadetId));
  const active = data.loans.filter((l) => l.cadetId === Number(cadetId) && l.status === "issued");
  const bookList = data.books.filter((book) => !book.archived && `${book.title} ${book.author} ${book.code}`.toLowerCase().includes(bookQuery.toLowerCase())).slice(0, 6);
  const selectedBooks = bookIds.map((id) => data.books.find((b) => b.id === id)).filter((book): book is NonNullable<typeof book> => Boolean(book));
  const toggle = (id: number) => setBookIds((old) => old.includes(id) ? old.filter((value) => value !== id) : [...old, id]);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const result = await action("issueBooks", { cadetId: Number(cadetId), bookIds, issueDate, dueDate });
    if (result?.loans && Array.isArray(result.loans)) { onFinished(result.loans as Loan[], Number(cadetId)); if (embedded) { setBookIds([]); setCadetId(""); setBookQuery(""); } }
  };
  return <form className={`issue-form ${embedded ? "issue-embedded" : ""}`} onSubmit={submit}><div className="form-section-label">01  SELECT A CADET</div><div className="search-field cadet-search"><Search size={16} /><input placeholder="Filter cadets by name or ID..." value={cadetQuery} onChange={(e) => setCadetQuery(e.target.value)} /></div><select className="full-select" aria-label="Select cadet" required value={cadetId} onChange={(e) => setCadetId(e.target.value)}><option value="">Choose a registered cadet</option>{data.cadets.filter((c) => c.status === "active" && `${c.fullName} ${c.cadetId}`.toLowerCase().includes(cadetQuery.toLowerCase())).map((c) => <option key={c.id} value={c.id}>{c.fullName} · {c.cadetId} · Class {c.className}</option>)}</select>
    {cadet && <div className="selected-cadet"><Avatar name={cadet.fullName} src={cadet.photo} size="md" /><div><strong>{cadet.fullName}</strong><span>{cadet.cadetId} · Class {cadet.className} · {cadet.house || "No house"}</span></div><span className="selected-cadet-count">{active.length}/{data.settings.borrowingLimit} issued</span></div>}
    <div className="form-section-label spaced">02  CHOOSE BOOKS <small>({bookIds.length} selected)</small></div><div className="search-field"><Search size={16} /><input value={bookQuery} onChange={(e) => setBookQuery(e.target.value)} placeholder="Search available books by title, author or ID..." /></div><div className="issue-book-list">{bookList.map((book) => { const available = availableCopies(book, data); const ownHold = data.reservations.some((r) => r.bookId === book.id && r.cadetId === Number(cadetId) && r.status === "approved"); const canSelect = available > 0 || ownHold; const checked = bookIds.includes(book.id); return <button type="button" key={book.id} disabled={!canSelect && !checked} className={`issue-book-option ${checked ? "selected" : ""}`} onClick={() => toggle(book.id)}><BookCover title={book.title} cover={book.cover} id={book.id} size="xs" /><span><strong>{book.title}</strong><small>{book.author} · {book.code}</small></span><span className="issue-option-end"><small>{canSelect ? `${available + (ownHold ? 1 : 0)} available` : "Unavailable"}</small><i>{checked ? <Check size={15} /> : <Plus size={15} />}</i></span></button>; })}{!bookList.length && <div className="empty-inline">No matching books in the collection.</div>}</div>
    {selectedBooks.length > 0 && <div className="selected-chips">{selectedBooks.map((book) => <button type="button" key={book.id} onClick={() => toggle(book.id)}>{book.title} <X size={13} /></button>)}</div>}
    <div className="form-section-label spaced">03  SET DUE DATE</div><div className="form-grid two"><Field label="Issue date" required><input required type="date" max={todayISO()} value={issueDate} onChange={(e) => { setIssueDate(e.target.value); if (e.target.value) setDueDate(shiftDate(e.target.value, data.settings.borrowingDays)); }} /></Field><Field label="Expected return" required><input required type="date" min={shiftDate(issueDate || todayISO(), 1)} value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></Field></div><div className="issue-form-foot"><div><Clock3 size={16} /> {data.settings.borrowingDays}-day standard loan · {data.settings.borrowingLimit}-book limit</div><Button type="submit" icon={ArrowUpRight} disabled={!cadetId || !bookIds.length}>Issue {bookIds.length || ""} {bookIds.length === 1 ? "book" : "books"}</Button></div>
  </form>;
}

export function ReturnForm({ loan: initialLoan, onClose }: { loan?: Loan | null; onClose: () => void }) {
  const { snapshot, action, openModal } = useLibrary();
  const { data } = snapshot;
  const [loanId, setLoanId] = useState(String(initialLoan?.id ?? ""));
  const [query, setQuery] = useState("");
  const [returnedAt, setReturnedAt] = useState(todayISO());
  const [condition, setCondition] = useState("returned");
  const [conditionNote, setConditionNote] = useState("");
  const loan = data.loans.find((l) => l.id === Number(loanId) && l.status === "issued");
  const book = data.books.find((b) => b.id === loan?.bookId);
  const cadet = data.cadets.find((c) => c.id === loan?.cadetId);
  const open = data.loans.filter((l) => l.status === "issued" && (() => { const b = data.books.find((item) => item.id === l.bookId); const c = data.cadets.find((item) => item.id === l.cadetId); return `${b?.title} ${b?.code} ${c?.fullName} ${c?.cadetId}`.toLowerCase().includes(query.toLowerCase()); })());
  const overdueDays = loan ? daysBetween(loan.dueDate, returnedAt) : 0;
  const projectedFine = overdueDays * data.settings.finePerDay;
  const submit = async (event: FormEvent) => { event.preventDefault(); const result = await action("returnBook", { id: Number(loanId), returnedAt, condition, conditionNote }); if (result?.loan) { onClose(); openModal("receipt", { type: "return", loan: result.loan, overdueDays: result.overdueDays, fineAmount: result.fineAmount }); } };
  return <form className="entry-form" onSubmit={submit}><div className="form-section-label">FIND AN ACTIVE LOAN</div><div className="search-field"><Search size={16} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search cadet ID, name, title or book ID..." /></div><select className="full-select" aria-label="Select loan" required value={loanId} onChange={(e) => setLoanId(e.target.value)}><option value="">Select an issued book</option>{open.map((item) => { const b = data.books.find((book) => book.id === item.bookId); const c = data.cadets.find((cadet) => cadet.id === item.cadetId); return <option value={item.id} key={item.id}>{c?.fullName} · {c?.cadetId} — {b?.title}</option>; })}</select>{loan && <div className="return-selected"><BookCover title={book?.title ?? "Book"} cover={book?.cover} id={book?.id} size="sm" /><div><strong>{book?.title}</strong><span>Borrowed by {cadet?.fullName} · {cadet?.cadetId}</span><small>Issued {formatDate(loan.issueDate)} · Due {formatDate(loan.dueDate)}</small></div><StatusPill status={loan.dueDate < todayISO() ? "overdue" : "issued"} /></div>}
    <div className="form-grid two"><Field label="Actual return date" required><input required type="date" max={todayISO()} min={loan?.issueDate} value={returnedAt} onChange={(e) => setReturnedAt(e.target.value)} /></Field><Field label="Book condition"><select value={condition} onChange={(e) => setCondition(e.target.value)}><option value="returned">Good condition</option><option value="damaged">Damaged</option><option value="lost">Lost</option></select></Field></div>{condition !== "returned" && <Field label="Condition details"><textarea rows={2} value={conditionNote} onChange={(e) => setConditionNote(e.target.value)} placeholder="Describe the damage or loss..." /></Field>}{loan && <div className={`fine-preview ${overdueDays ? "has-fine" : ""}`}><div><Clock3 size={17} /><span>{overdueDays ? `${overdueDays} day${overdueDays > 1 ? "s" : ""} overdue` : "Returned on time"}</span></div><div>Calculated fine <strong>{money(projectedFine)}</strong></div></div>}<div className="form-actions"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" icon={RotateCcw} disabled={!loanId}>Record return</Button></div></form>;
}

export function FineForm({ initialLoan, onClose }: { initialLoan?: Loan | null; onClose: () => void }) {
  const { snapshot, action, openModal } = useLibrary();
  const { data } = snapshot;
  const outstanding = data.loans.filter((l) => l.fineAmount > l.finePaid);
  const [loanId, setLoanId] = useState(String(initialLoan?.id ?? outstanding[0]?.id ?? ""));
  const loan = outstanding.find((l) => l.id === Number(loanId));
  const [amount, setAmount] = useState(loan ? String(loan.fineAmount - loan.finePaid) : "");
  const [note, setNote] = useState("");
  const book = data.books.find((b) => b.id === loan?.bookId);
  const cadet = data.cadets.find((c) => c.id === loan?.cadetId);
  const submit = async (event: FormEvent) => { event.preventDefault(); const result = await action("payFine", { id: Number(loanId), amount: Number(amount), note }); if (result?.payment) { onClose(); openModal("receipt", { type: "fine", payment: result.payment, loan }); } };
  return <form className="entry-form" onSubmit={submit}><Field label="Fine record"><select value={loanId} onChange={(e) => { setLoanId(e.target.value); const selected = outstanding.find((l) => l.id === Number(e.target.value)); setAmount(selected ? String(selected.fineAmount - selected.finePaid) : ""); }}><option value="">Select outstanding fine</option>{outstanding.map((item) => { const c = data.cadets.find((cadet) => cadet.id === item.cadetId); const b = data.books.find((book) => book.id === item.bookId); return <option key={item.id} value={item.id}>{c?.fullName} — {b?.title} · {money(item.fineAmount - item.finePaid)} due</option>; })}</select></Field>{loan ? <div className="fine-record-card"><div><span>CADET</span><strong>{cadet?.fullName} · {cadet?.cadetId}</strong></div><div><span>BOOK</span><strong>{book?.title}</strong></div><div><span>OUTSTANDING BALANCE</span><strong className="overdue-text">{money(loan.fineAmount - loan.finePaid)}</strong></div></div> : <EmptyState title="No outstanding fines" description="All recorded fines have been settled." />}<div className="form-grid two"><Field label="Payment amount (Rs.)" required><input type="number" required min="1" max={loan ? loan.fineAmount - loan.finePaid : undefined} value={amount} onChange={(e) => setAmount(e.target.value)} /></Field><Field label="Payment note"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Cash payment" /></Field></div><div className="form-actions"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" icon={CreditCard} disabled={!loan}>Record payment</Button></div></form>;
}

export function ReservationForm({ onClose }: { onClose: () => void }) {
  const { snapshot, action } = useLibrary();
  const { data } = snapshot;
  const [cadetId, setCadetId] = useState("");
  const [bookId, setBookId] = useState("");
  const [reservedAt, setReservedAt] = useState(todayISO());
  const [expiresAt, setExpiresAt] = useState(shiftDate(todayISO(), 7));
  const [note, setNote] = useState("");
  return <form className="entry-form" onSubmit={async (event) => { event.preventDefault(); if (await action("reserveBook", { cadetId: Number(cadetId), bookId: Number(bookId), reservedAt, expiresAt, note })) onClose(); }}><Field label="Cadet" required><select required value={cadetId} onChange={(e) => setCadetId(e.target.value)}><option value="">Select an active cadet</option>{data.cadets.filter((c) => c.status === "active").map((c) => <option key={c.id} value={c.id}>{c.fullName} · {c.cadetId}</option>)}</select></Field><Field label="Book" required><select required value={bookId} onChange={(e) => setBookId(e.target.value)}><option value="">Select a book</option>{data.books.filter((b) => !b.archived).map((b) => <option key={b.id} value={b.id}>{b.title} · {b.code} ({availableCopies(b, data)} available)</option>)}</select></Field><div className="form-grid two"><Field label="Reservation date" required><input type="date" required value={reservedAt} onChange={(e) => setReservedAt(e.target.value)} /></Field><Field label="Collect by"><input type="date" min={reservedAt} value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} /></Field></div><Field label="Note"><textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note for the reservation..." /></Field><div className="form-info"><CalendarDays size={17} /> New reservations start as pending. Approve them from the reservation queue.</div><div className="form-actions"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" icon={Plus}>Create reservation</Button></div></form>;
}

export function CadetDetails({ cadet: initialCadet, onClose }: { cadet: Cadet; onClose: () => void }) {
  const { snapshot, openModal } = useLibrary();
  const { data } = snapshot;
  const cadet = data.cadets.find((c) => c.id === initialCadet.id) || initialCadet;
  const history = data.loans.filter((l) => l.cadetId === cadet.id);
  const current = history.filter((l) => l.status === "issued");
  const returned = history.filter((l) => l.status !== "issued");
  const overdue = current.filter((l) => l.dueDate < todayISO());
  const fine = history.reduce((sum, l) => sum + Math.max(0, l.fineAmount - l.finePaid), 0);
  return <div className="cadet-detail"><div className="cadet-detail-header"><Avatar name={cadet.fullName} src={cadet.photo} size="xl" /><div><span className="eyebrow">CADET PROFILE {cadet.isDemo && "· DEMONSTRATION"}</span><h3>{cadet.fullName}</h3><p>{cadet.cadetId} · Class {cadet.className} · {cadet.house || "No house"}</p><StatusPill status={cadet.status} /></div><Button variant="secondary" onClick={() => { onClose(); openModal("cadet", cadet); }}>Edit profile</Button></div><div className="cadet-profile-stats"><div><strong>{history.length}</strong><span>Total borrowed</span></div><div><strong>{returned.length}</strong><span>Returned</span></div><div><strong>{current.length}</strong><span>Currently issued</span></div><div><strong>{overdue.length}</strong><span>Overdue</span></div><div><strong>{money(fine)}</strong><span>Unpaid fines</span></div></div><div className="detail-grid"><div><span>CADET ID</span><strong>{cadet.cadetId}</strong></div><div><span>CLASS & BATCH</span><strong>{cadet.className} · {cadet.batch || "—"}</strong></div><div><span>HOUSE / SQUADRON</span><strong>{cadet.house || "—"}</strong></div><div><span>REGISTERED</span><strong>{formatDate(cadet.registeredAt)}</strong></div><div><span>PHONE</span><strong>{cadet.phone || "—"}</strong></div><div><span>EMAIL</span><strong>{cadet.email || "—"}</strong></div></div>{cadet.notes && <p className="detail-description">{cadet.notes}</p>}<div className="detail-section-title"><h4>Complete borrowing history</h4><Button icon={ArrowUpRight} onClick={() => { onClose(); openModal("issue", { cadetId: cadet.id }); }}>Issue to cadet</Button></div><div className="table-scroll"><table className="data-table compact-table"><thead><tr><th>BOOK</th><th>ISSUED</th><th>DUE</th><th>RETURNED</th><th>STATUS</th><th>FINE</th></tr></thead><tbody>{history.map((loan) => { const book = data.books.find((b) => b.id === loan.bookId); return <tr key={loan.id}><td><strong>{book?.title}</strong><span className="table-sub">{book?.code}</span></td><td className="muted-cell">{formatDate(loan.issueDate)}</td><td className="muted-cell">{formatDate(loan.dueDate)}</td><td className="muted-cell">{formatDate(loan.returnedAt)}</td><td><StatusPill status={loan.status === "issued" && loan.dueDate < todayISO() ? "overdue" : loan.status} /></td><td>{loan.fineAmount ? money(loan.fineAmount - loan.finePaid) : "—"}</td></tr>; })}</tbody></table>{!history.length && <EmptyState icon={GraduationCap} title="No borrowing history yet" description="This cadet hasn't borrowed a book yet." />}</div></div>;
}

export type ReceiptRecord = { type: "issue" | "return" | "fine"; loans?: Loan[]; loan?: Loan; payment?: FinePayment; cadetId?: number; fineAmount?: number; overdueDays?: number };
export function ReceiptView({ record, onClose }: { record: ReceiptRecord; onClose: () => void }) {
  const { snapshot } = useLibrary();
  const { data } = snapshot;
  const receiptLoans = record.type === "issue" ? (record.loans || []) : record.loan ? [record.loan] : [];
  const loan = receiptLoans[0] || record.loan;
  const cadet = data.cadets.find((c) => c.id === (record.cadetId || loan?.cadetId));
  const librarian = data.librarians.find((l) => l.id === (record.type === "return" ? loan?.returnedBy : record.type === "fine" ? record.payment?.receivedBy : loan?.issuedBy));
  const heading = record.type === "issue" ? "Book issue receipt" : record.type === "return" ? "Book return receipt" : "Fine payment receipt";
  const reference = `${record.type === "issue" ? "ISS" : record.type === "return" ? "RET" : "PAY"}-${String(record.payment?.id || loan?.id || 0).padStart(5, "0")}`;
  return <div><div className="receipt-sheet"><div className="receipt-top"><img src={data.settings.logo || "/images/mcs-crest.png"} alt="College crest" /><div><strong>{data.settings.institution.toUpperCase()}</strong><span>{data.settings.libraryName}</span></div></div><div className="receipt-rule" /><div className="receipt-heading"><div><span>OFFICIAL LIBRARY RECORD</span><h3>{heading}</h3></div><div><small>RECEIPT NO.</small><strong>{reference}</strong></div></div><div className="receipt-meta"><div><span>CADET</span><strong>{cadet?.fullName || "—"}</strong><small>{cadet?.cadetId || "—"} · Class {cadet?.className || "—"}</small></div><div><span>DATE</span><strong>{formatDate(record.type === "issue" ? loan?.issueDate : record.type === "return" ? loan?.returnedAt : record.payment?.paidAt)}</strong><small>{record.type === "issue" ? "Date of issue" : record.type === "return" ? "Date of return" : "Date of payment"}</small></div></div><table className="receipt-table"><thead><tr><th>DESCRIPTION</th><th>{record.type === "issue" ? "DUE DATE" : "DETAILS"}</th></tr></thead><tbody>{record.type === "fine" ? <tr><td>Fine payment for {data.books.find((b) => b.id === loan?.bookId)?.title || "library book"}</td><td>{money(record.payment?.amount || 0)}</td></tr> : receiptLoans.map((item) => <tr key={item.id}><td><strong>{data.books.find((b) => b.id === item.bookId)?.title}</strong><small>{data.books.find((b) => b.id === item.bookId)?.code}</small></td><td>{record.type === "issue" ? formatDate(item.dueDate) : <>{item.status.toUpperCase()}{item.fineAmount > 0 && <small>{money(item.fineAmount)} fine</small>}</>}</td></tr>)}</tbody></table>{record.type === "return" && <div className="receipt-total"><span>{record.overdueDays || 0} overdue days</span><strong>Fine: {money(record.fineAmount || 0)}</strong></div>}{record.type === "fine" && <div className="receipt-total"><span>Payment received</span><strong>{money(record.payment?.amount || 0)}</strong></div>}<div className="receipt-footer"><div><span>HANDLED BY</span><strong>{librarian?.fullName || "Demonstration record"}</strong></div><div className="receipt-signature">Authorized signature</div></div><p className="receipt-message">{data.settings.tagline} · Please keep this receipt for your records.</p></div><div className="form-actions receipt-actions"><Button variant="secondary" onClick={onClose}>Close</Button><Button icon={Printer} onClick={() => window.print()}>Print receipt</Button></div></div>;
}
