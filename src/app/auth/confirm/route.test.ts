import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
  verifyOtp: vi.fn(),
  finishAuth: vi.fn(),
  isSameOrigin: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: mocks.createSupabaseServerClient,
}));

vi.mock("@/lib/auth/http", () => ({
  finishAuth: mocks.finishAuth,
}));

vi.mock("@/lib/http", () => ({
  isSameOrigin: mocks.isSameOrigin,
}));

import { POST } from "./route";

describe("POST /auth/confirm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isSameOrigin.mockReturnValue(true);
    mocks.verifyOtp.mockResolvedValue({ error: null });
    mocks.finishAuth.mockResolvedValue("/admin/login");
    mocks.createSupabaseServerClient.mockResolvedValue({
      auth: { verifyOtp: mocks.verifyOtp },
    });
  });

  it("applies the shared account MFA gate to email-link sessions", async () => {
    const body = new FormData();
    body.set("token_hash", "abcdefghijklmnop");
    body.set("type", "magiclink");
    body.set("next", "/account");

    const response = await POST(
      new NextRequest("https://www.daddybailando.com/auth/confirm", { method: "POST", body }),
    );

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://www.daddybailando.com/admin/login");
    expect(mocks.finishAuth).toHaveBeenCalledWith("/account");
  });
});
