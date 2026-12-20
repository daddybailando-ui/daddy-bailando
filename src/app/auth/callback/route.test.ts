import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  finishAuth: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: mocks.createSupabaseServerClient,
}));

vi.mock("@/lib/auth/http", () => ({
  finishAuth: mocks.finishAuth,
}));

import { GET } from "./route";

describe("GET /auth/callback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.exchangeCodeForSession.mockResolvedValue({ error: null });
    mocks.finishAuth.mockResolvedValue("/admin/login");
    mocks.createSupabaseServerClient.mockResolvedValue({
      auth: { exchangeCodeForSession: mocks.exchangeCodeForSession },
    });
  });

  it("applies the shared account MFA gate to OAuth callback sessions", async () => {
    const response = await GET(
      new NextRequest("https://www.daddybailando.com/auth/callback?code=one-time-code&next=%2Faccount"),
    );

    expect(response.headers.get("location")).toBe("https://www.daddybailando.com/admin/login");
    expect(mocks.finishAuth).toHaveBeenCalledWith("/account");
  });
});
