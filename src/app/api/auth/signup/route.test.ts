import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  readAuthBody: vi.fn(),
  overLimit: vi.fn(),
  openAuthClient: vi.fn(),
  signUp: vi.fn(),
}));

vi.mock("@/lib/auth/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/http")>();
  return { ...actual, ...mocks };
});

import { POST } from "./route";

describe("POST /api/auth/signup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.readAuthBody.mockResolvedValue({
      blocked: null,
      body: {
        email: "listener@example.com",
        password: "A-secret-password-1",
        confirmPassword: "A-secret-password-1",
        next: "/account",
        website: "",
      },
    });
    mocks.overLimit.mockResolvedValue(false);
    mocks.signUp.mockResolvedValue({ error: null });
    mocks.openAuthClient.mockResolvedValue({ auth: { signUp: mocks.signUp } });
  });

  it("sends confirmation links to the app's one-time confirmation handler", async () => {
    const response = await POST(
      new Request("https://www.daddybailando.com/api/auth/signup", { method: "POST" }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, verify: true });
    expect(mocks.signUp).toHaveBeenCalledWith({
      email: "listener@example.com",
      password: "A-secret-password-1",
      options: {
        emailRedirectTo: "https://www.daddybailando.com/auth/confirm?next=%2Faccount",
      },
    });
  });
});
