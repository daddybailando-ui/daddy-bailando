"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

type ShellState = {
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  sheetOpen: boolean;
  setSheetOpen: (open: boolean) => void;
};

const ShellContext = createContext<ShellState | null>(null);

/** Tracks which overlay is open so the header never hides behind one (FR-NAV-06). */
export function ShellProvider({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const value = useMemo(
    () => ({ menuOpen, setMenuOpen, searchOpen, setSearchOpen, sheetOpen, setSheetOpen }),
    [menuOpen, searchOpen, sheetOpen],
  );
  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>;
}

export function useShell(): ShellState {
  const context = useContext(ShellContext);
  if (!context) throw new Error("useShell must be used inside ShellProvider");
  return context;
}
