import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  readAuthBody: vi.fn(),
  overLimit: vi.fn(),
  openAuthClient: vi.fn(),
  createSupabaseServerClient: vi.fn(),
  signInWithPassword: vi.fn(),
  getUser: vi.fn(),
  getAuthenticatorAssuranceLevel: vi.fn(),
  signOut: vi.fn(),
  rememberListener: vi.fn(),
}));

vi.mock("@/lib/auth/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/http")>();
  return {
    ...actual,
    readAuthBody: mocks.readAuthBody,
    overLimit: mocks.overLimit,
    openAuthClient: mocks.openAuthClient,
  };
});

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: mocks.createSupabaseServerClient,
  supabaseConfigured: () => true,
}));

vi.mock("@/lib/auth/remember", () => ({
  rememberListener: mocks.rememberListener,
}));

import { POST } from "./route";

describe("POST /api/auth/signin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.readAuthBody.mockResolvedValue({
      blocked: null,
      body: {
        email: "music@daddybailando.de",
        password: "A-secret-password-1",
        next: "/account",
        website: "",
      },
    });
    mocks.overLimit.mockResolvedValue(false);
    mocks.signInWithPassword.mockResolvedValue({ error: null });
    mocks.getUser.mockResolvedValue({
      data: { user: { email: "music@daddybailando.de" } },
      error: null,
    });
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: "aal1", nextLevel: "aal2" },
      error: null,
    });
    mocks.signOut.mockResolvedValue({ error: null });
    const client = {
      auth: {
        signInWithPassword: mocks.signInWithPassword,
        getUser: mocks.getUser,
        signOut: mocks.signOut,
        mfa: { getAuthenticatorAssuranceLevel: mocks.getAuthenticatorAssuranceLevel },
      },
    };
    mocks.openAuthClient.mockResolvedValue(client);
    mocks.createSupabaseServerClient.mockResolvedValue(client);
  });

  it("does not leave an admin signed in through customer sign-in without aal2", async () => {
    const response = await POST(new Request("https://www.daddybailando.com/api/auth/signin", { method: "POST" }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, next: "/admin/login" });
    expect(mocks.signOut).toHaveBeenCalledOnce();
    expect(mocks.rememberListener).not.toHaveBeenCalled();
  });

  it("allows an admin sign-in to continue only when Supabase reports aal2", async () => {
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: "aal2", nextLevel: "aal2" },
      error: null,
    });

    const response = await POST(new Request("https://www.daddybailando.com/api/auth/signin", { method: "POST" }));

    expect(await response.json()).toEqual({ ok: true, next: "/account" });
    expect(mocks.signOut).not.toHaveBeenCalled();
    expect(mocks.rememberListener).toHaveBeenCalledWith("/account");
  });

  it("does not apply the admin MFA gate to a normal customer", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { email: "listener@example.com" } },
      error: null,
    });

    const response = await POST(new Request("https://www.daddybailando.com/api/auth/signin", { method: "POST" }));

    expect(await response.json()).toEqual({ ok: true, next: "/account" });
    expect(mocks.getAuthenticatorAssuranceLevel).not.toHaveBeenCalled();
    expect(mocks.rememberListener).toHaveBeenCalledWith("/account");
  });
});
