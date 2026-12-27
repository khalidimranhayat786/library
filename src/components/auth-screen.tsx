"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, ArrowRight, CheckCircle2, Clock3, Eye, EyeOff, ShieldCheck, Sparkles } from "lucide-react";

export type AuthMode = "login" | "register";
export type AuthScreenProps = {
  mode: AuthMode;
  setMode: (mode: AuthMode) => void;
  onSuccess: (sessionToken: string, accountId: number) => Promise<void>;
  onDemo: () => Promise<void>;
  first: boolean;
  notify: (message: string, error?: boolean) => void;
};

export function AuthForm({ mode, setMode, onSuccess, onDemo, first, notify }: AuthScreenProps) {
  const [form, setForm] = useState({ fullName: "", username: "", email: "", identity: "", password: "", confirmPassword: "" });
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [error, setError] = useState("");
  const [pendingUsername, setPendingUsername] = useState("");

  const enterDemo = async () => {
    setDemoBusy(true); setError("");
    try { await onDemo(); }
    catch (reason) { setError((reason as Error).message || "Could not open the demo workspace."); }
    finally { setDemoBusy(false); }
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      let response: Response;
      let raw: string;
      try {
        response = await fetch("/api/auth", {
          method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: mode, ...form }), signal: controller.signal,
        });
        raw = await response.text();
      } finally { clearTimeout(timeout); }
      let result: { error?: string; pending?: boolean; message?: string; sessionToken?: string | null; user?: { id: number } };
      try { result = JSON.parse(raw); }
      catch { throw new Error(`Sign-in service returned an unexpected response (${response.status}). Open the site in a browser tab and try again.`); }
      if (!response.ok) {
        if (response.status === 403 && result.error?.includes("awaiting administrator approval")) {
          setPendingUsername(form.identity.trim());
          setForm((old) => ({ ...old, password: "" }));
          return;
        }
        throw new Error(result.error || result.message || `Sign-in failed (${response.status}). Please try again.`);
      }
      if (result.pending) {
        setPendingUsername(form.username.trim());
        setForm((old) => ({ ...old, identity: old.username, password: "", confirmPassword: "" }));
        return;
      }
      if (!result.sessionToken || typeof result.user?.id !== "number") throw new Error("Your account was verified, but no session was returned. Please try again.");
      await onSuccess(result.sessionToken, result.user.id);
      notify(mode === "register" ? "Administrator account created. Welcome to your library!" : "Signed in successfully. Welcome back!");
    } catch (reason) {
      const message = (reason as Error).message || "Unable to continue.";
      setError((reason as Error).name === "AbortError" ? "Sign-in timed out. Please try again." : message === "Failed to fetch" ? "Cannot reach the library server. Open the offline Windows edition or explore the demo." : message);
    } finally { setBusy(false); }
  };

  if (pendingUsername) return <div className="auth-form-wrap pending-state">
    <span className="pending-icon"><Clock3 size={26} /></span>
    <span className="auth-eyebrow">REGISTRATION RECEIVED</span>
    <h2>One step to go.</h2>
    <p className="auth-intro">The account <strong>{pendingUsername.includes("@") ? pendingUsername : `@${pendingUsername}`}</strong> has been created. An administrator must approve it before it can access the real library. Your password and request are saved securely.</p>
    <div className="pending-info"><CheckCircle2 size={18} /><span>No need to register again. Ask the library administrator to approve your account from <strong>Librarian management</strong>.</span></div>
    <button type="button" className="auth-submit" disabled={demoBusy} onClick={enterDemo}><Sparkles size={17} />{demoBusy ? "Opening demo..." : "Explore demo while you wait"}<ArrowRight size={17} /></button>
    <button type="button" className="auth-back-link" onClick={() => { setPendingUsername(""); setMode("login"); }}>Back to sign in</button>
    {error && <div className="auth-error"><AlertCircle size={16} />{error}</div>}
  </div>;

  return <div className="auth-form-wrap">
    <div className="auth-eyebrow"><ShieldCheck size={15} /> SECURE LIBRARIAN ACCESS</div>
    <h2>{mode === "register" ? first ? "Lead the library." : "Join the library team." : "Welcome back."}</h2>
    <p className="auth-intro">{mode === "register" ? first ? "Create the first librarian account. You will be the administrator." : "New librarian accounts need administrator approval before they can sign in." : "Sign in to manage your collection, cadets and circulation."}</p>
    <div className="auth-tabs"><button className={mode === "login" ? "active" : ""} type="button" onClick={() => { setMode("login"); setError(""); }}>Sign in</button><button className={mode === "register" ? "active" : ""} type="button" onClick={() => { setMode("register"); setError(""); }}>Create account</button></div>
    <form onSubmit={submit} className="auth-form">
      {mode === "register" && <>
        <label>Full name<input required autoComplete="name" maxLength={180} value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} placeholder="Your full name" /></label>
        <div className="auth-two"><label>Username<input required autoComplete="username" minLength={3} maxLength={30} pattern="[A-Za-z0-9._-]{3,30}" title="3–30 letters, numbers, dots, underscores or hyphens" value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} placeholder="e.g. librarian" /></label><label>Email address<input required type="email" autoComplete="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="you@college.edu.pk" /></label></div>
      </>}
      {mode === "login" && <label>Username or email<input required autoComplete="username" value={form.identity} onChange={(event) => setForm({ ...form, identity: event.target.value })} placeholder="Enter username or email" /></label>}
      <label>Password<div className="auth-password"><input required minLength={mode === "register" ? 8 : undefined} type={visible ? "text" : "password"} autoComplete={mode === "register" ? "new-password" : "current-password"} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder={mode === "register" ? "At least 8 characters" : "Enter your password"} /><button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? "Hide password" : "Show password"}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
      {mode === "register" && <label>Confirm password<input required minLength={8} type={visible ? "text" : "password"} autoComplete="new-password" value={form.confirmPassword} onChange={(event) => setForm({ ...form, confirmPassword: event.target.value })} placeholder="Re-enter password" /></label>}
      {error && <div className="auth-error" role="alert"><AlertCircle size={16} />{error}</div>}
      <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Please wait..." : mode === "register" ? first ? "Create administrator account" : "Request librarian access" : "Sign in to library"}<ArrowRight size={17} /></button>
    </form>
    <div className="auth-demo-entry"><div className="auth-demo-symbol"><Sparkles size={20} /></div><div><strong>Just looking around?</strong><span>Try the demo account. No password or approval required. Your real library stays private.</span></div><button type="button" onClick={enterDemo} disabled={demoBusy}>{demoBusy ? "Opening..." : "Explore demo account"} <ArrowRight size={14} /></button></div>
    {mode === "login" && <p className="recovery-note"><ShieldCheck size={14} /> Forgot your password? Ask your local administrator to reset it.</p>}
    <div className="auth-footer-mark"><span /> KNOWLEDGE · DISCIPLINE · EXCELLENCE <span /></div>
  </div>;
}

export function AuthPage({ mode, setMode, onSuccess, onDemo, first, notify }: AuthScreenProps) {
  return <div className="auth-page"><div className="auth-visual"><div className="auth-visual-shade" /><div className="auth-visual-content"><div className="auth-brand"><img src="/images/mcs-crest.png" alt="Military College Sui crest" /><div><strong>MUDASIR RIAZ</strong><span>LIBRARY MANAGEMENT SYSTEM</span></div></div><div className="auth-visual-copy"><span>THE MCSB LIBRARY EXPERIENCE</span><h1>A library built<br />for <em>leaders.</em></h1><p>A home for discovery, discipline and the ideas that shape tomorrow.</p><div className="auth-visual-line" /><small>MILITARY COLLEGE SUI · BALOCHISTAN, PAKISTAN</small></div></div></div><div className="auth-form-side"><AuthForm mode={mode} setMode={setMode} onSuccess={onSuccess} onDemo={onDemo} first={first} notify={notify} /></div></div>;
}
