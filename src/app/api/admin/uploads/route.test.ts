import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
  getUser: vi.fn(),
  getAuthenticatorAssuranceLevel: vi.fn(),
  getDb: vi.fn(),
  storageConfigured: vi.fn(),
  signedUploadUrl: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: mocks.createSupabaseServerClient,
  supabaseConfigured: () => true,
}));

vi.mock("@/lib/db/client", () => ({ getDb: mocks.getDb }));

vi.mock("@/lib/storage/r2", () => ({
  keys: { original: vi.fn(() => "original.wav") },
  signedUploadUrl: mocks.signedUploadUrl,
  storageConfigured: mocks.storageConfigured,
}));

import { POST } from "./route";

describe("POST /api/admin/uploads", () => {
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
    mocks.storageConfigured.mockReturnValue(true);
    mocks.signedUploadUrl.mockResolvedValue("https://storage.example/upload");
  });

  it("rejects a direct signed-upload request from an admin session without aal2", async () => {
    const response = await POST(
      new Request("https://www.daddybailando.com/api/admin/uploads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind: "audio",
          ownerId: "song-123",
          filename: "track.wav",
          contentType: "audio/wav",
        }),
      }),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(401);
    expect(mocks.storageConfigured).not.toHaveBeenCalled();
    expect(mocks.signedUploadUrl).not.toHaveBeenCalled();
  });

  it("issues a signed upload URL when the admin session has aal2", async () => {
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: "aal2", nextLevel: "aal2" },
      error: null,
    });

    const response = await POST(
      new Request("https://www.daddybailando.com/api/admin/uploads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind: "audio",
          ownerId: "song-123",
          filename: "track.wav",
          contentType: "audio/wav",
        }),
      }),
      { params: Promise.resolve({}) },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      uploadUrl: "https://storage.example/upload",
      key: "original.wav",
    });
    expect(mocks.signedUploadUrl).toHaveBeenCalledOnce();
  });
});
