import { hash } from "bcryptjs";
import { performDemoAction } from "@/lib/demo-actions";
import type { Activity, Librarian, Snapshot } from "@/lib/types";
import type { VaultPayload } from "@/lib/offline-vault";

const required = (value: unknown, label: string, max: number) => {
  const result = String(value ?? "").trim();
  if (!result || result.length > max) throw new Error(`${label} is required and must be ${max} characters or less.`);
  return result;
};
const nextId = (items: { id: number }[]) => Math.max(0, ...items.map((item) => item.id)) + 1;

/** Changes only the encrypted browser copy; never sends a mutation to the server. */
export async function performOfflineAction(current: VaultPayload, name: string, input: Record<string, unknown> = {}) {
  const before = current.snapshot;
  if (name === "clearDemo") throw new Error("Do not clear real records offline. Use the online administrator tools instead.");
  // The demo engine's profile action replaces the whole staff list with one
  // person. Real offline libraries must only change the signed-in librarian.
  if (name === "updateDemoProfile") name = "updateOfflineProfile";

  if (name === "updateOfflineProfile") {
    const snapshot = JSON.parse(JSON.stringify(before)) as Snapshot;
    const backup = JSON.parse(JSON.stringify(current.backup)) as VaultPayload["backup"];
    const me = snapshot.me;
    if (!me) throw new Error("Unlock the offline library before editing your profile.");
    const fullName = required(input.fullName, "Full name", 180);
    const email = required(input.email, "Email", 255).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
    if (snapshot.data.librarians.some((person) => person.id !== me.id && person.email === email)) throw new Error("That email is already in use.");
    const photo = input.photo === undefined ? me.photo : input.photo ? String(input.photo) : null;
    if (photo && (!/^data:image\/(png|jpeg|webp);base64,/.test(photo) || photo.length > 1_500_000)) throw new Error("Upload an image smaller than 1 MB.");
    const updated: Librarian = { ...me, fullName, email, photo };
    snapshot.me = updated;
    snapshot.data.librarians = snapshot.data.librarians.map((person) => person.id === me.id ? updated : person);
    backup.data.librarians = backup.data.librarians.map((person) => person.id === me.id ? { ...person, fullName, email, photo } : person);
    const message = "Profile updated in the offline copy.";
    const activity: Activity = { id: nextId(snapshot.data.activities), type: "staff", message, entityType: "librarian",
      entityId: me.id, actorId: me.id, isDemo: false, createdAt: new Date().toISOString() };
    snapshot.data.activities.unshift(activity);
    return { payload: { ...current, backup, snapshot, unsynced: current.unsynced + 1 }, result: { message, user: updated } };
  }

  if (name === "saveStaff" || name === "resetStaffPassword") {
    if (before.me?.role !== "admin") throw new Error("Administrator access is required to manage librarians.");
    const snapshot = JSON.parse(JSON.stringify(before)) as Snapshot;
    const backup = JSON.parse(JSON.stringify(current.backup)) as VaultPayload["backup"];
    const now = new Date().toISOString();
    let message = "";
    let entityId = 0;
    if (name === "saveStaff") {
      const id = input.id ? Number(input.id) : null;
      const existing = id ? snapshot.data.librarians.find((person) => person.id === id) : null;
      if (id && !existing) throw new Error("Librarian not found.");
      const fullName = required(input.fullName, "Full name", 180);
      const username = required(input.username, "Username", 30).toLowerCase();
      const email = required(input.email, "Email", 255).toLowerCase();
      if (!/^[a-z0-9._-]{3,30}$/.test(username) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid username and email address.");
      if (snapshot.data.librarians.some((person) => person.id !== id && (person.username === username || person.email === email))) throw new Error("That username or email is already in use.");
      const role = String(input.role || "librarian");
      const status = String(input.status || "active");
      if (!["admin", "librarian"].includes(role) || !["active", "pending", "inactive"].includes(status)) throw new Error("Choose a valid role and status.");
      if (id === snapshot.me?.id && (role !== "admin" || status !== "active")) throw new Error("You cannot remove your own administrator access.");
      const photo = input.photo === undefined ? existing?.photo ?? null : input.photo ? String(input.photo) : null;
      if (photo && (!/^data:image\/(png|jpeg|webp);base64,/.test(photo) || photo.length > 1_500_000)) throw new Error("Upload an image smaller than 1 MB.");
      entityId = id ?? nextId(snapshot.data.librarians);
      const safe: Librarian = { id: entityId, fullName, username, email, role, status, photo,
        createdAt: existing?.createdAt ?? now, lastLoginAt: existing?.lastLoginAt ?? null };
      if (existing) {
        snapshot.data.librarians = snapshot.data.librarians.map((person) => person.id === id ? safe : person);
        backup.data.librarians = backup.data.librarians.map((person) => person.id === id ? { ...person, ...safe } : person);
      } else {
        const password = String(input.password ?? "");
        if (password.length < 8 || password.length > 128) throw new Error("Password must be at least 8 characters.");
        snapshot.data.librarians.push(safe);
        backup.data.librarians.push({ ...safe, passwordHash: await hash(password, 12) });
      }
      if (snapshot.me?.id === id) snapshot.me = safe;
      message = existing ? "Librarian updated in the offline copy." : "Librarian added to the offline copy.";
    } else {
      const id = Number(input.id);
      const staff = snapshot.data.librarians.find((person) => person.id === id);
      if (!staff) throw new Error("Librarian not found.");
      const password = String(input.password ?? "");
      if (password.length < 8 || password.length > 128) throw new Error("Temporary password must be at least 8 characters.");
      const passwordHash = await hash(password, 12);
      backup.data.librarians = backup.data.librarians.map((person) => person.id === id ? { ...person, passwordHash } : person);
      entityId = id;
      message = `Temporary password updated for ${staff.fullName} in the offline copy.`;
    }
    const activity: Activity = { id: nextId(snapshot.data.activities), type: "staff", message,
      entityType: "librarian", entityId, actorId: snapshot.me!.id, isDemo: false, createdAt: now };
    snapshot.data.activities.unshift(activity);
    return { payload: { ...current, backup, snapshot, unsynced: current.unsynced + 1 }, result: { message } };
  }

  const changed = performDemoAction(before, name, input);
  const snapshot = changed.snapshot;
  // The shared validation engine also powers the invented demo. Preserve the
  // identity of existing sample rows, but mark new real offline records as real.
  for (const book of snapshot.data.books) book.isDemo = before.data.books.find((item) => item.id === book.id)?.isDemo ?? false;
  for (const cadet of snapshot.data.cadets) cadet.isDemo = before.data.cadets.find((item) => item.id === cadet.id)?.isDemo ?? false;
  for (const loan of snapshot.data.loans) loan.isDemo = before.data.loans.find((item) => item.id === loan.id)?.isDemo ?? false;
  for (const activity of snapshot.data.activities) {
    if (!before.data.activities.some((item) => item.id === activity.id)) {
      activity.isDemo = false;
      activity.message = activity.message.replace(/\bdemo\b/gi, "offline");
    }
  }
  const result = { ...changed.result };
  if (typeof result.message === "string") result.message = result.message.replace(/\bdemo\b/gi, "offline");
  return { payload: { ...current, snapshot, unsynced: current.unsynced + 1 }, result };
}
