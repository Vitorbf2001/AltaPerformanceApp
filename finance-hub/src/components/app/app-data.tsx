"use client";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { TxInput } from "@/lib/actions/transactions";

export interface RefAccount {
  id: string;
  name: string;
  kind: string;
  scope: "personal" | "shared";
  owner_member_id: string | null;
  archived: boolean;
}
export interface RefCategory {
  id: string;
  name: string;
  kind: "income" | "expense" | "reserve" | "goal" | "transfer";
  parent_id: string | null;
  archived: boolean;
  color: string;
}
export interface RefMember {
  id: string;
  display_name: string;
  user_id: string | null;
  color: string;
}

export interface AppData {
  accounts: RefAccount[];
  categories: RefCategory[];
  members: RefMember[];
  meId: string;
  canWrite: boolean;
  isAdmin: boolean;
  today: string;
  spaceId: string;
}

export type TxDraft = Partial<TxInput> & { id?: string | null; amountText?: string; receipt_path?: string | null };

interface Ctx extends AppData {
  openTransaction: (draft?: TxDraft) => void;
  draft: TxDraft | null;
  closeTransaction: () => void;
}

const AppDataContext = createContext<Ctx | null>(null);

export function AppDataProvider({ value, children }: { value: AppData; children: React.ReactNode }) {
  const [draft, setDraft] = useState<TxDraft | null>(null);
  const openTransaction = useCallback((d?: TxDraft) => setDraft(d ?? {}), []);
  const closeTransaction = useCallback(() => setDraft(null), []);
  const ctx = useMemo(() => ({ ...value, openTransaction, draft, closeTransaction }), [value, openTransaction, draft, closeTransaction]);
  return <AppDataContext.Provider value={ctx}>{children}</AppDataContext.Provider>;
}

export function useAppData(): Ctx {
  const c = useContext(AppDataContext);
  if (!c) throw new Error("useAppData fora do provider");
  return c;
}
