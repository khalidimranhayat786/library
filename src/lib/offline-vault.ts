import type { Activity, Book, Cadet, Category, FinePayment, Librarian, LibrarySettings, Loan, Reservation, Snapshot } from "@/lib/types";

export type FullBackup = {
  format: "mcs-library-backup";
  version: 1;
  exportedAt: string;
  institution?: string;
  data: {
    categories: Category[];
    librarians: (Librarian & { passwordHash: string })[];
    settings: LibrarySettings[];
    books: Book[];
    cadets: Cadet[];
    loans: Loan[];
    reservations: Reservation[];
    finePayments: FinePayment[];
    activities: Activity[];
  };
};
export type VaultPayload = { snapshot: Snapshot; backup: FullBackup; unsynced: number };
export type VaultMetadata = { savedAt: string; updatedAt: string; libraryName: string; books: number; cadets: number; unsynced: number };
type VaultRecord = { version: 1; salt: number[]; iv: number[]; encrypted: ArrayBuffer; metadata: VaultMetadata };

const databaseName = "mcs-library-private-offline-v1";
const iterations = 250000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains("vault")) request.result.createObjectStore("vault"); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Browser storage is unavailable."));
    request.onblocked = () => reject(new Error("Close other library tabs and try again."));
  });
}
async function readRecord(): Promise<VaultRecord | null> {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction("vault", "readonly");
      const request = transaction.objectStore("vault").get("primary");
      request.onsuccess = () => resolve((request.result as VaultRecord) ?? null);
      request.onerror = () => reject(request.error);
    });
  } finally { database.close(); }
}
async function writeRecord(record: VaultRecord) {
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction("vault", "readwrite");
      transaction.objectStore("vault").put(record, "primary");
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally { database.close(); }
}
async function deriveKey(passphrase: string, salt: Uint8Array) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt as BufferSource, iterations, hash: "SHA-256" }, material,
    { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
function validateBackup(backup: FullBackup) {
  const data = backup?.data;
  if (backup?.format !== "mcs-library-backup" || backup.version !== 1 || !data ||
    !Array.isArray(data.books) || !Array.isArray(data.cadets) || !Array.isArray(data.loans) ||
    !Array.isArray(data.categories) || !Array.isArray(data.reservations) || !Array.isArray(data.librarians) ||
    !Array.isArray(data.finePayments) || !Array.isArray(data.activities) || !Array.isArray(data.settings) || !data.settings[0]) {
    throw new Error("The library backup is incomplete. Download a fresh full backup before going offline.");
  }
}
export function snapshotFromBackup(backup: FullBackup, account: Librarian): Snapshot {
  validateBackup(backup);
  const raw = backup.data;
  const staff: Librarian[] = raw.librarians.map((person) => ({
    id: person.id, fullName: person.fullName, username: person.username, email: person.email,
    role: person.role, status: person.status, photo: person.photo,
    createdAt: String(person.createdAt), lastLoginAt: person.lastLoginAt ? String(person.lastLoginAt) : null,
  }));
  const me = staff.find((person) => person.id === account.id) ?? account;
  const newest = <T extends { id: number }>(rows: T[]) => [...rows].sort((left, right) => right.id - left.id);
  return { me, setupRequired: false, demoMode: raw.books.some((book) => book.isDemo) || raw.cadets.some((cadet) => cadet.isDemo),
    data: { categories: [...raw.categories].sort((left, right) => left.name.localeCompare(right.name)),
      books: newest(raw.books), cadets: newest(raw.cadets), loans: newest(raw.loans),
      reservations: newest(raw.reservations), activities: newest(raw.activities),
      payments: newest(raw.finePayments), librarians: newest(staff), settings: raw.settings[0] } };
}
export function exportOfflineBackup(payload: VaultPayload): FullBackup {
  const { data } = payload.snapshot;
  const staff = payload.backup.data.librarians.map((stored) => {
    const current = data.librarians.find((person) => person.id === stored.id);
    return current ? { ...stored, fullName: current.fullName, email: current.email, username: current.username,
      role: current.role, status: current.status, photo: current.photo } : stored;
  });
  return { ...payload.backup, exportedAt: new Date().toISOString(), data: {
    ...payload.backup.data, categories: data.categories, books: data.books, cadets: data.cadets,
    loans: data.loans, reservations: data.reservations, finePayments: data.payments,
    activities: data.activities, settings: [data.settings], librarians: staff,
  } };
}
export async function offlineVaultInfo(): Promise<VaultMetadata | null> {
  try { return (await readRecord())?.metadata ?? null; }
  catch { return null; }
}

/** Download public report modules and static chunks before the connection goes away. */
export async function warmOfflineAssets() {
  if (!("serviceWorker" in navigator) || !("caches" in window)) throw new Error("Offline website caching is unavailable in this browser. Use the Windows edition instead.");
  await navigator.serviceWorker.ready;
  await Promise.all([import("xlsx"), import("jspdf"), import("jspdf-autotable")]);
  const paths = [...new Set(performance.getEntriesByType("resource").map((entry) => {
    try {
      const url = new URL(entry.name);
      return url.origin === location.origin && url.pathname.startsWith("/_next/static/") ? url.pathname + url.search : "";
    } catch { return ""; }
  }).filter(Boolean))];
  // Use whichever shell cache the service worker created (its name is versioned in public/sw.js).
  const cacheName = (await caches.keys()).find((name) => name.startsWith("mcsb-library-shell-")) ?? "mcsb-library-shell-v6";
  const cache = await caches.open(cacheName);
  let failed = 0;
  await Promise.all(paths.map(async (path) => {
    try {
      if (await cache.match(path)) return;
      const response = await fetch(path, { cache: "reload", credentials: "same-origin" });
      if (!response.ok) { failed++; return; }
      await cache.put(path, response);
    } catch { failed++; }
  }));
  // One flaky optional chunk must not block saving the library; only give up if most failed.
  if (paths.length && failed > paths.length / 2) throw new Error("The website files could not be cached. Reconnect and retry the offline download.");
}
/**
 * The snapshot already holds every record, and exportOfflineBackup() rebuilds
 * those sections from it. Keep only the staff accounts (with password hashes)
 * and settings in the stored backup, so books, cadets, photos and covers are
 * not saved and re-encrypted twice on every edit.
 */
function slimForStorage(payload: VaultPayload): VaultPayload {
  const { backup } = payload;
  return { ...payload, backup: { ...backup, data: { ...backup.data, categories: [], books: [], cadets: [], loans: [],
    reservations: [], finePayments: [], activities: [], settings: backup.data.settings.slice(0, 1) } } };
}
export async function saveOfflineVault(payload: VaultPayload, key: CryptoKey, salt: Uint8Array, originalSavedAt?: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = encoder.encode(JSON.stringify(slimForStorage(payload)));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain);
  const time = new Date().toISOString();
  const record: VaultRecord = { version: 1, salt: Array.from(salt), iv: Array.from(iv), encrypted,
    metadata: { savedAt: originalSavedAt ?? time, updatedAt: time, libraryName: payload.snapshot.data.settings.libraryName,
      books: payload.snapshot.data.books.length, cadets: payload.snapshot.data.cadets.length, unsynced: payload.unsynced } };
  await writeRecord(record);
  return record.metadata;
}
export async function createOfflineVault(passphrase: string, payload: VaultPayload) {
  if (passphrase.length < 8) throw new Error("Choose an offline passphrase of at least 8 characters.");
  if (!crypto.subtle || !globalThis.indexedDB) throw new Error("Encrypted offline storage is unavailable. Open this site in a current Chrome or Edge browser tab.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(passphrase, salt);
  const metadata = await saveOfflineVault(payload, key, salt);
  try { await navigator.storage?.persist?.(); } catch { /* The encrypted vault is still saved without this optional permission. */ }
  return { key, salt, metadata };
}
export async function unlockOfflineVault(passphrase: string) {
  const record = await readRecord();
  if (!record) throw new Error("No complete offline library is saved in this browser. Reconnect once and download it from Backup & Restore.");
  try {
    const salt = new Uint8Array(record.salt);
    const key = await deriveKey(passphrase, salt);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: new Uint8Array(record.iv) }, key, record.encrypted);
    const payload = JSON.parse(decoder.decode(plain)) as VaultPayload;
    validateBackup(payload.backup);
    if (!payload.snapshot?.data?.books || !payload.snapshot.me) throw new Error("Incomplete offline library");
    return { payload, key, salt, metadata: record.metadata };
  } catch { throw new Error("Incorrect offline passphrase or damaged local copy. Your online records have not been changed."); }
}
