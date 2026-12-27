"use client";

import { createContext, useContext } from "react";
import type { Snapshot } from "@/lib/types";
import type { VaultMetadata } from "@/lib/offline-vault";

export type View = "dashboard" | "books" | "cadets" | "issue" | "return" | "history" | "overdue" | "reservations" | "categories" | "staff" | "reports" | "notifications" | "settings" | "backup";
export type ModalName = "book" | "cadet" | "cadetDetails" | "category" | "staff" | "resetPassword" | "issue" | "return" | "fine" | "reservation" | "profile" | "password" | "import" | "restore" | "receipt" | "offlineSetup" | null;
export type ActionResult = Record<string, unknown> | null;
export type WorkspaceMode = "server" | "demo" | "offline";
export type LibraryContextValue = {
  snapshot: Snapshot;
  workspaceMode: WorkspaceMode;
  offlineInfo: VaultMetadata | null;
  view: View;
  navigate: (view: View) => void;
  openModal: (name: ModalName, record?: unknown) => void;
  action: (name: string, payload?: Record<string, unknown>) => Promise<ActionResult>;
  refresh: () => Promise<void>;
  openAuth: (mode?: "login" | "register") => void;
  exploreDemo: () => Promise<void>;
  prepareOffline: (passphrase: string) => Promise<void>;
  openOfflineVault: () => Promise<void>;
  signOut: () => Promise<void>;
  downloadBackup: () => Promise<void>;
  globalQuery: string;
  setGlobalQuery: (value: string) => void;
  notify: (message: string, error?: boolean) => void;
};
export const LibraryContext = createContext<LibraryContextValue | null>(null);
export function useLibrary() {
  const context = useContext(LibraryContext);
  if (!context) throw new Error("Library context is missing");
  return context;
}
