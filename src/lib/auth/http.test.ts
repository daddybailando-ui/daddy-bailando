import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
  getUser: vi.fn(),
  getAuthenticatorAssuranceLevel: vi.fn(),
  signOut: vi.fn(),
  rememberListener: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: mocks.createSupabaseServerClient,
  supabaseConfigured: () => true,
}));

vi.mock("@/lib/auth/remember", () => ({
  rememberListener: mocks.rememberListener,
}));

import { finishAuth } from "./http";

describe("finishAuth", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUser.mockResolvedValue({
      data: { user: { email: "music@daddybailando.de" } },
      error: null,
    });
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: "aal1", nextLevel: "aal2" },
      error: null,
    });
    mocks.signOut.mockResolvedValue({ error: null });
    mocks.rememberListener.mockResolvedValue(undefined);
    mocks.createSupabaseServerClient.mockResolvedValue({
      auth: {
        getUser: mocks.getUser,
        signOut: mocks.signOut,
        mfa: { getAuthenticatorAssuranceLevel: mocks.getAuthenticatorAssuranceLevel },
      },
    });
  });

  it("signs an allowlisted admin out and sends them to admin sign-in without aal2", async () => {
    await expect(finishAuth("/account")).resolves.toBe("/admin/login");

    expect(mocks.signOut).toHaveBeenCalledOnce();
    expect(mocks.rememberListener).not.toHaveBeenCalled();
  });

  it("fails closed if the assurance level cannot be checked", async () => {
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: null, error: new Error("unavailable") });

    await expect(finishAuth("/account")).resolves.toBe("/admin/login");

    expect(mocks.signOut).toHaveBeenCalledOnce();
    expect(mocks.rememberListener).not.toHaveBeenCalled();
  });

  it("keeps a customer sign-in on its requested safe path without checking admin MFA", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { email: "listener@example.com" } },
      error: null,
    });

    await expect(finishAuth("/account")).resolves.toBe("/account");

    expect(mocks.getAuthenticatorAssuranceLevel).not.toHaveBeenCalled();
    expect(mocks.signOut).not.toHaveBeenCalled();
    expect(mocks.rememberListener).toHaveBeenCalledWith("/account");
  });

  it("keeps an allowlisted admin session only when Supabase reports aal2", async () => {
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: "aal2", nextLevel: "aal2" },
      error: null,
    });

    await expect(finishAuth("/account")).resolves.toBe("/account");

    expect(mocks.signOut).not.toHaveBeenCalled();
    expect(mocks.rememberListener).toHaveBeenCalledWith("/account");
  });
});
