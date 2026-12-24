import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
  getUser: vi.fn(),
  getAuthenticatorAssuranceLevel: vi.fn(),
  getDb: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: mocks.createSupabaseServerClient,
  supabaseConfigured: () => true,
}));

vi.mock("@/lib/db/client", () => ({ getDb: mocks.getDb }));

import { DELETE } from "./route";

describe("DELETE /api/admin/songs/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.ADMIN_DEV_BYPASS;
    mocks.getUser.mockResolvedValue({
      data: {
        user: {
          email: "music@daddybailando.de",
          app_metadata: { admin: true },
        },
      },
      error: null,
    });
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: "aal1", nextLevel: "aal2" },
      error: null,
    });
    mocks.createSupabaseServerClient.mockResolvedValue({
      auth: {
        getUser: mocks.getUser,
        mfa: { getAuthenticatorAssuranceLevel: mocks.getAuthenticatorAssuranceLevel },
      },
    });
    mocks.getDb.mockReturnValue({});
  });

  it("denies a destructive request unless the session has completed MFA", async () => {
    const response = await DELETE(
      new Request("https://www.daddybailando.com/api/admin/songs/00000000-0000-4000-8000-000000000001", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: "00000000-0000-4000-8000-000000000001" }) },
    );

    expect(response.status).toBe(401);
    expect(mocks.getDb).not.toHaveBeenCalled();
  });

  it("denies MFA-verified admin accounts outside the two authorized accounts", async () => {
    mocks.getUser.mockResolvedValue({
      data: {
        user: {
          email: "daddybailando@gmail.com",
          app_metadata: { admin: true },
        },
      },
      error: null,
    });
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: "aal2", nextLevel: "aal2" },
      error: null,
    });

    const response = await DELETE(
      new Request("https://www.daddybailando.com/api/admin/songs/00000000-0000-4000-8000-000000000001", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: "00000000-0000-4000-8000-000000000001" }) },
    );

    expect(response.status).toBe(403);
  });
});
