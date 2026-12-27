"use client";

import type { CSSProperties, ReactNode } from "react";
import { useEffect } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Inbox, X, type LucideIcon } from "lucide-react";

export function PageIntro({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: ReactNode }) {
  return <div className="page-intro"><div><div className="eyebrow">{eyebrow || "LIBRARY WORKSPACE"}</div><h1>{title}</h1>{description && <p>{description}</p>}</div>{action && <div className="page-intro-actions">{action}</div>}</div>;
}
export function CardHeading({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return <div className="card-heading"><div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div>{action}</div>;
}
export function Button({ children, variant = "primary", icon: Icon, onClick, type = "button", disabled, className = "", title }: { children: ReactNode; variant?: "primary" | "secondary" | "ghost" | "gold" | "danger"; icon?: LucideIcon; onClick?: () => void; type?: "button" | "submit"; disabled?: boolean; className?: string; title?: string }) {
  return <button type={type} title={title} disabled={disabled} onClick={onClick} className={`btn btn-${variant} ${className}`}>{Icon && <Icon size={16} strokeWidth={2.1} />}{children}</button>;
}
export function IconButton({ icon: Icon, onClick, title, className = "", disabled }: { icon: LucideIcon; onClick?: () => void; title: string; className?: string; disabled?: boolean }) {
  return <button type="button" aria-label={title} title={title} disabled={disabled} onClick={onClick} className={`icon-btn ${className}`}><Icon size={17} strokeWidth={1.9} /></button>;
}
export function StatusPill({ status, dot = true }: { status: string; dot?: boolean }) {
  const key = status.toLowerCase().replace(/\s+/g, "-");
  return <span className={`status-pill status-${key}`}>{dot && <span className="status-dot" />}{status.charAt(0).toUpperCase() + status.slice(1)}</span>;
}
export function Avatar({ name, src, size = "md" }: { name: string; src?: string | null; size?: "xs" | "sm" | "md" | "lg" | "xl" }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";
  const tones = ["#e4eaf6", "#e7e2f3", "#e1edf0", "#f4e8df", "#e8eadc"];
  const tone = tones[name.length % tones.length];
  return <span className={`avatar avatar-${size}`} style={{ background: src ? "transparent" : tone }} title={name}>{src ? <img src={src} alt={name} /> : initials}</span>;
}
export function BookCover({ title, cover, id = 0, size = "sm" }: { title: string; cover?: string | null; id?: number; size?: "xs" | "sm" | "md" | "lg" }) {
  const palette = ["#273f68", "#a66056", "#668b7b", "#695684", "#a67844", "#3d748a", "#76635b", "#4f6993"];
  const color = palette[Math.abs(id) % palette.length];
  return <div className={`book-cover book-cover-${size}`} style={{ "--book-color": color } as CSSProperties} aria-label={`Cover for ${title}`}>
    {cover ? <img src={cover} alt={`${title} cover`} /> : <><span className="book-cover-mark">✦</span><span className="book-cover-title">{title}</span><span className="book-cover-bottom">MCS LIBRARY</span></>}
  </div>;
}
export function StatCard({ label, value, hint, icon: Icon, tone = "blue", onClick }: { label: string; value: string | number; hint: string; icon: LucideIcon; tone?: "blue" | "gold" | "green" | "red" | "violet"; onClick?: () => void }) {
  return <button className={`stat-card stat-${tone}`} type="button" onClick={onClick}><div className="stat-top"><div className="stat-icon"><Icon size={21} strokeWidth={1.9} /></div><ArrowRight size={16} className="stat-arrow" /></div><div className="stat-value">{value}</div><div className="stat-label">{label}</div><div className="stat-hint">{hint}</div></button>;
}
export function EmptyState({ icon: Icon = Inbox, title, description, action }: { icon?: LucideIcon; title: string; description?: string; action?: ReactNode }) {
  return <div className="empty-state"><div className="empty-icon"><Icon size={23} /></div><h3>{title}</h3>{description && <p>{description}</p>}{action}</div>;
}
export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (page: number) => void }) {
  const max = Math.max(1, Math.ceil(total / pageSize));
  return <div className="pager"><span>Showing <strong>{total ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, total)}</strong> of <strong>{total}</strong> records</span><div><button aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft size={17} /></button><span className="pager-current">{page} / {max}</span><button aria-label="Next page" disabled={page >= max} onClick={() => onPage(page + 1)}><ChevronRight size={17} /></button></div></div>;
}
export function Field({ label, children, hint, required }: { label: string; children: ReactNode; hint?: string; required?: boolean }) {
  return <label className="field"><span className="field-label">{label}{required && <i> *</i>}</span>{children}{hint && <span className="field-hint">{hint}</span>}</label>;
}
export function ModalFrame({ title, eyebrow, children, onClose, wide = false, footer }: { title: string; eyebrow?: string; children: ReactNode; onClose: () => void; wide?: boolean; footer?: ReactNode }) {
  useEffect(() => { const fn = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); }; window.addEventListener("keydown", fn); document.body.style.overflow = "hidden"; return () => { window.removeEventListener("keydown", fn); document.body.style.overflow = ""; }; }, [onClose]);
  return <div className="modal-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div className={`modal-panel ${wide ? "modal-wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}><div className="modal-head"><div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h2>{title}</h2></div><IconButton icon={X} onClick={onClose} title="Close dialog" /></div><div className="modal-body">{children}</div>{footer && <div className="modal-footer">{footer}</div>}</div></div>;
}
export function LinkButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return <button type="button" className="link-button" onClick={onClick}>{children}<ArrowRight size={15} /></button>;
}
