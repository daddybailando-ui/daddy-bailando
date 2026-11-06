"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useShell } from "./ShellContext";

// The dialog, its results and the search request code load on first use, not with every page.
const SearchDialog = dynamic(() => import("./SearchDialog"));

/** Search overlay (FR-LIB-13). Ctrl K or Command K opens it from anywhere. */
export function SearchOverlay() {
  const { searchOpen, setSearchOpen } = useShell();
  const [everOpened, setEverOpened] = useState(false);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setSearchOpen]);

  // Stay mounted after the first open so the close animation can finish.
  if (searchOpen && !everOpened) setEverOpened(true);
  return everOpened ? <SearchDialog /> : null;
}
