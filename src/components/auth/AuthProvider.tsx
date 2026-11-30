"use client";

import dynamic from "next/dynamic";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { clearPending, loadPending, savePending, type PendingAction } from "@/lib/auth/pending";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

// The dialog and the sign-in form load the first time someone needs them (NFR-03).
const AuthDialog = dynamic(() => import("./AuthDialog").then((module) => module.AuthDialog));

const IDLE_LOOKUP_MS = 1200;

type Status = "unknown" | "in" | "out";

export type AuthContextValue = {
  /** Sign-in is set up on this site. When false nothing is gated and the server says what is unavailable. */
  authEnabled: boolean;
  /** Signed-in listeners hear whole songs (site setting); signed-out visitors hear the preview. */
  memberFullPlay: boolean;
  signedIn: boolean;
  /** The session has been looked up; before that, nothing should claim the visitor is signed out. */
  ready: boolean;
  email: string | null;
  /** Account name from sign-in (Google or the address). Null when signed out. */
  name: string | null;
  /** Profile picture address. Null when the account has none. */
  avatarUrl: string | null;
  /** The action a signed-out visitor tried, waiting for sign-in. */
  pending: PendingAction | null;
  /**
   * Runs `run` at once for a signed-in visitor; otherwise opens the sign-in dialog and remembers
   * `action`, which is finished after sign-in (see PendingActionRunner).
   */
  requireAuth: (action: PendingAction, run: () => void) => void;
  /** Opens the dialog regardless of what the page believes, for when the server answered 401. */
  openSignIn: (action: PendingAction) => void;
  /** Forgets the pending action (memory and browser storage). */
  finishPending: () => void;
  /**
   * Takes the pending action for completion. Only one open tab gets it, because the browser
   * storage is shared; the others get null.
   */
  claimPending: () => PendingAction | null;
};

const AuthContext = createContext<AuthContextValue | null>(null);

type Flags = { authEnabled: boolean; requireSignInToBuy: boolean; memberFullPlay: boolean };

/** Which actions need an account. Playlists always do; buying and full play follow the site settings. */
export function needsSignIn(action: PendingAction, flags: Flags): boolean {
  if (!flags.authEnabled) return false;
  if (action.type === "buy" || action.type === "buy-many" || action.type === "buy-album") {
    return flags.requireSignInToBuy;
  }
  if (action.type === "play") return flags.memberFullPlay;
  return true;
}

type SessionAnswer = { signedIn: boolean; email: string | null; name: string | null; avatarUrl: string | null };

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

async function fetchSession(): Promise<SessionAnswer | null> {
  try {
    const response = await fetch("/api/session", { cache: "no-store" });
    if (!response.ok) return null;
    const data = (await response.json()) as { signedIn?: unknown; email?: unknown; name?: unknown; avatarUrl?: unknown };
    return {
      signedIn: data.signedIn === true,
      email: textOrNull(data.email),
      name: textOrNull(data.name),
      avatarUrl: textOrNull(data.avatarUrl),
    };
  } catch {
    return null;
  }
}

export function AuthProvider({
  authEnabled,
  requireSignInToBuy,
  memberFullPlay,
  children,
}: Flags & { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("unknown");
  const [email, setEmail] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [dialog, setDialog] = useState<{ action: PendingAction; open: boolean } | null>(null);
  const statusRef = useRef<Status>("unknown");
  const triggerRef = useRef<HTMLElement | null>(null);

  const apply = useCallback((answer: SessionAnswer | null): Status => {
    const next: Status = answer === null ? "unknown" : answer.signedIn ? "in" : "out";
    statusRef.current = next;
    setStatus(next);
    setEmail(answer?.email ?? null);
    setName(answer?.name ?? null);
    setAvatarUrl(answer?.avatarUrl ?? null);
    return next;
  }, []);

  const refresh = useCallback(async (): Promise<Status> => apply(await fetchSession()), [apply]);

  // Learn the state once the page is idle, and pick up an action that was waiting for a sign-in redirect.
  useEffect(() => {
    if (!authEnabled) return;
    const waiting = loadPending(window.localStorage);
    if (!waiting) clearPending(window.localStorage);
    // Without a waiting action the lookup can wait until the page has settled, so it never competes with the first paint.
    const timer = window.setTimeout(
      () => {
        if (waiting) setPending(waiting);
        void refresh();
      },
      waiting ? 0 : IDLE_LOOKUP_MS,
    );
    return () => window.clearTimeout(timer);
  }, [authEnabled, refresh]);

  // The header name updates as soon as sign-in finishes, including when the visitor comes back from Google or an email link.
  useEffect(() => {
    if (!authEnabled || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return;
    const supabase = createSupabaseBrowserClient();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "INITIAL_SESSION" || event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        void refresh();
      }
    });
    return () => data.subscription.unsubscribe();
  }, [authEnabled, refresh]);

  // Signing in from an email link happens in another tab; when this tab is shown again, look again.
  useEffect(() => {
    if (!authEnabled) return;
    function onVisible() {
      if (document.visibilityState === "visible" && statusRef.current !== "in") void refresh();
    }
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [authEnabled, refresh]);

  const finishPending = useCallback(() => {
    setPending(null);
    clearPending(window.localStorage);
  }, []);

  const claimPending = useCallback((): PendingAction | null => {
    const stored = loadPending(window.localStorage);
    setPending(null);
    clearPending(window.localStorage);
    return stored;
  }, []);

  const openSignIn = useCallback((action: PendingAction) => {
    statusRef.current = "out";
    setStatus("out");
    setEmail(null);
    setName(null);
    setAvatarUrl(null);
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    savePending(action, window.localStorage);
    setPending(action);
    setDialog({ action, open: true });
  }, []);

  const requireAuth = useCallback(
    (action: PendingAction, run: () => void) => {
      if (!needsSignIn(action, { authEnabled, requireSignInToBuy, memberFullPlay }) || statusRef.current === "in") {
        run();
        return;
      }
      if (statusRef.current === "out") {
        openSignIn(action);
        return;
      }
      // Not known yet: ask once. If the answer cannot be had, run the action and let the server decide (401 reopens this).
      const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      void refresh().then((next) => {
        if (next === "out") {
          openSignIn(action);
          if (trigger) triggerRef.current = trigger;
        } else run();
      });
    },
    [authEnabled, memberFullPlay, openSignIn, refresh, requireSignInToBuy],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      authEnabled,
      memberFullPlay,
      signedIn: status === "in",
      ready: status !== "unknown",
      email,
      name,
      avatarUrl,
      pending,
      requireAuth,
      openSignIn,
      finishPending,
      claimPending,
    }),
    [authEnabled, memberFullPlay, avatarUrl, claimPending, email, finishPending, name, openSignIn, pending, requireAuth, status],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      {dialog ? (
        <AuthDialog
          // Signed in (here or in another tab) while it is open: it closes and the runner finishes the action.
          open={dialog.open && status !== "in"}
          action={dialog.action}
          onOpenChange={(open) => {
            if (!open) setDialog((current) => (current ? { ...current, open: false } : current));
          }}
          onClosed={() => setDialog(null)}
          onAbandon={finishPending}
          returnFocusTo={triggerRef}
        />
      ) : null}
    </AuthContext.Provider>
  );
}

const SIGNED_OUT: AuthContextValue = {
  authEnabled: false,
  memberFullPlay: false,
  signedIn: false,
  ready: true,
  email: null,
  name: null,
  avatarUrl: null,
  pending: null,
  requireAuth: (_action, run) => run(),
  openSignIn: () => undefined,
  finishPending: () => undefined,
  claimPending: () => null,
};

export function useAuth(): AuthContextValue {
  // Outside the provider (the admin area) nothing is gated.
  return useContext(AuthContext) ?? SIGNED_OUT;
}

/**
 * The one hook every protected button uses: `const requireAuth = useRequireAuth();` then
 * `requireAuth({ type: "playlist", song }, () => openPicker(song))`. The server checks the session
 * again on every protected route, so this only decides whether to show the dialog.
 */
export function useRequireAuth(): AuthContextValue["requireAuth"] {
  return useAuth().requireAuth;
}
