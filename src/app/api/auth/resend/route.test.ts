import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  readAuthBody: vi.fn(),
  overLimit: vi.fn(),
  openAuthClient: vi.fn(),
  resend: vi.fn(),
}));

vi.mock("@/lib/auth/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/http")>();
  return { ...actual, ...mocks };
});

import { POST } from "./route";

describe("POST /api/auth/resend", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.readAuthBody.mockResolvedValue({
      blocked: null,
      body: { email: "listener@example.com", next: "/account", website: "" },
    });
    mocks.overLimit.mockResolvedValue(false);
    mocks.resend.mockResolvedValue({ error: null });
    mocks.openAuthClient.mockResolvedValue({
      auth: { resend: mocks.resend },
    });
  });

  it("reports success only when Supabase accepts the resend", async () => {
    const response = await POST(
      new Request("https://example.com/api/auth/resend", { method: "POST" }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(mocks.resend).toHaveBeenCalledWith({
      type: "signup",
      email: "listener@example.com",
      options: { emailRedirectTo: "https://example.com/auth/confirm?next=%2Faccount" },
    });
  });

  it("surfaces resend delivery failures without exposing provider details", async () => {
    mocks.resend.mockResolvedValue({ error: { code: "smtp_error", message: "private detail" } });
    mocks.openAuthClient.mockResolvedValue({
      auth: { resend: mocks.resend },
    });

    const response = await POST(
      new Request("https://example.com/api/auth/resend", { method: "POST" }),
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
  });

  it("returns a rate-limit response when Supabase throttles email delivery", async () => {
    mocks.resend.mockResolvedValue({
      error: { code: "over_email_send_rate_limit", message: "rate limit" },
    });
    mocks.openAuthClient.mockResolvedValue({
      auth: { resend: mocks.resend },
    });

    const response = await POST(
      new Request("https://example.com/api/auth/resend", { method: "POST" }),
    );

    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "limited" });
  });
});
