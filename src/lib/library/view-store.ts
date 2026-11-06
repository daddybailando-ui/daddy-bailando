/** FR-LIB-05: the grid or list choice is remembered in the browser. */
export type LibraryView = "grid" | "list";

const KEY = "db.library.view";
const listeners = new Set<() => void>();

function read(): LibraryView {
  try {
    return window.localStorage.getItem(KEY) === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}

export const viewStore = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    const onStorage = (event: StorageEvent) => {
      if (event.key === KEY) listener();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  },
  getSnapshot: read,
  getServerSnapshot: (): LibraryView => "grid",
  set(view: LibraryView): void {
    try {
      window.localStorage.setItem(KEY, view);
    } catch {
      // The choice then lasts only until the page is closed.
    }
    for (const listener of listeners) listener();
  },
};
