import type { Snapshot } from "@/lib/types";
import { createDemoSnapshot } from "@/lib/demo-fixtures";

const databaseName = "mcs-library-demo-v1";
const storageKey = "mcs-library-demo-snapshot";
const sessionKey = "mcs-library-demo-active";
let memorySnapshot: Snapshot | null = null;
let memorySession = false;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("workspace")) request.result.createObjectStore("workspace");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Demo storage is blocked by another tab."));
  });
}

export function demoSessionActive() {
  if (memorySession) return true;
  try { return sessionStorage.getItem(sessionKey) === "1"; } catch { return false; }
}
export function setDemoSessionActive(active: boolean) {
  memorySession = active;
  try { if (active) sessionStorage.setItem(sessionKey, "1"); else sessionStorage.removeItem(sessionKey); } catch { /* Restricted iframe storage. */ }
}

export async function readDemoSnapshot(): Promise<Snapshot | null> {
  try {
    const database = await openDatabase();
    const result = await new Promise<Snapshot | null>((resolve, reject) => {
      const transaction = database.transaction("workspace", "readonly");
      const request = transaction.objectStore("workspace").get("snapshot");
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(request.error);
    });
    database.close();
    if (result) { memorySnapshot = result; return result; }
  } catch { /* Fallback for browsers that restrict IndexedDB in an iframe. */ }
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) { const parsed = JSON.parse(saved) as Snapshot; memorySnapshot = parsed; return parsed; }
  } catch { /* Local storage may also be blocked. */ }
  return memorySnapshot;
}

export async function saveDemoSnapshot(snapshot: Snapshot) {
  memorySnapshot = snapshot;
  try {
    const database = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction("workspace", "readwrite");
      transaction.objectStore("workspace").put(snapshot, "snapshot");
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
    database.close();
    return true;
  } catch { /* Try small demo workspaces in localStorage instead. */ }
  try { localStorage.setItem(storageKey, JSON.stringify(snapshot)); return true; }
  catch { return false; }
}

export async function resetDemoSnapshot() {
  const fresh = createDemoSnapshot();
  await saveDemoSnapshot(fresh);
  return fresh;
}
