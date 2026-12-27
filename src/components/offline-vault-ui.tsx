"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, Database, Download, Eye, EyeOff, HardDriveDownload, LockKeyhole, ShieldCheck, Sparkles, WifiOff } from "lucide-react";
import { useLibrary } from "@/components/app-context";
import { Button } from "@/components/ui";
import type { VaultMetadata } from "@/lib/offline-vault";
import { formatDate } from "@/lib/types";

export function OfflineSetupForm({ onClose }: { onClose: () => void }) {
  const { prepareOffline, offlineInfo } = useLibrary();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError("");
    if (password !== confirm) { setError("Passphrases do not match."); return; }
    setBusy(true);
    try { await prepareOffline(password); onClose(); }
    catch (reason) { setError((reason as Error).message || "Unable to save offline library."); }
    finally { setBusy(false); }
  };
  return <form onSubmit={submit} className="offline-setup-form">
    <div className="offline-vault-intro"><span><HardDriveDownload size={23} /></span><div><strong>Take the complete library with you.</strong><p>Download books, cadet profiles, issue and return history, reservations, fines, categories, settings and staff accounts to this browser. The copy is encrypted on this PC.</p></div></div>
    <div className="offline-vault-list"><span><ShieldCheck size={16} /> Separate from the online database</span><span><WifiOff size={16} /> Works without internet after this download</span><span><Database size={16} /> Every offline change is saved automatically</span></div>
    <label className="field"><span className="field-label">Offline passphrase (at least 8 characters)</span><div className="password-input"><input type={visible ? "text" : "password"} required minLength={8} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Choose a strong passphrase" /><button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? "Hide passphrase" : "Show passphrase"}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
    <label className="field"><span className="field-label">Confirm offline passphrase</span><input type={visible ? "text" : "password"} required minLength={8} autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} placeholder="Enter it again" /></label>
    {Boolean(offlineInfo?.unsynced) && <p className="offline-vault-warning"><HardDriveDownload size={16} /> This browser already has {offlineInfo?.unsynced} local changes. Export an offline backup before replacing that copy.</p>}
    <p className="offline-vault-warning"><LockKeyhole size={16} /> Keep this passphrase safe. It cannot be recovered by the website. Offline edits stay on this device until you export a backup and deliberately restore it online.</p>
    {error && <div className="auth-error" role="alert">{error}</div>}
    <div className="form-actions"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" icon={Download} disabled={busy}>{busy ? "Encrypting library..." : "Download complete library"}</Button></div>
  </form>;
}

export function OfflineUnlockScreen({ info, onUnlock, onDemo, onOnline }: {
  info: VaultMetadata | null;
  onUnlock: (passphrase: string) => Promise<void>;
  onDemo: () => Promise<void>;
  onOnline: () => Promise<void>;
}) {
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const unlock = async (event: FormEvent) => {
    event.preventDefault(); setError(""); setBusy(true);
    try { await onUnlock(password); }
    catch (reason) { setError((reason as Error).message || "Unable to unlock offline library."); }
    finally { setBusy(false); }
  };
  return <main className="offline-vault-screen"><div className="offline-vault-card"><div className="offline-vault-brand"><img src="/images/mcs-crest.png" alt="Military College Sui crest" /><div><strong>MUDASIR RIAZ</strong><span>LIBRARY MANAGEMENT SYSTEM</span></div></div><span className="offline-vault-tag"><WifiOff size={15} /> FULL LIBRARY · OFFLINE</span>
    {info ? <><h1>Your library is here.</h1><p className="offline-vault-lead">Unlock the complete encrypted copy saved on this browser. Books, cadets and all library workflows are available without internet.</p><div className="offline-vault-summary"><div><strong>{info.books}</strong><span>Books</span></div><div><strong>{info.cadets}</strong><span>Cadets</span></div><div><strong>{info.unsynced}</strong><span>Local changes</span></div></div><p className="offline-vault-date">Saved {formatDate(info.savedAt)} · Updated {formatDate(info.updatedAt)}</p><form onSubmit={unlock}><label className="field"><span className="field-label">Your offline passphrase</span><div className="password-input"><input autoFocus required type={visible ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter the passphrase you chose" /><button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? "Hide passphrase" : "Show passphrase"}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>{error && <div className="auth-error" role="alert">{error}</div>}<Button type="submit" icon={LockKeyhole} disabled={busy} className="offline-unlock-button">{busy ? "Unlocking..." : "Open complete offline library"}</Button></form></> : <><h1>Download your library first.</h1><p className="offline-vault-lead">No complete offline copy is saved in this browser yet. Reconnect once, sign in as the administrator, then choose <strong>Backup & Restore → Download complete library</strong>. The browser-only demo remains available now.</p></>}
    <div className="offline-vault-secondary"><button type="button" onClick={onDemo}><Sparkles size={16} /> Explore offline demo <ArrowRight size={15} /></button><button type="button" onClick={onOnline}><ArrowRight size={16} /> Try online sign-in</button></div><p className="offline-vault-device">Using the Windows app instead? Open <a href="http://127.0.0.1:17711">http://127.0.0.1:17711</a> while it is running.</p></div></main>;
}
