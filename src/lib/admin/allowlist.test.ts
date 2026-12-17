import { describe, expect, it } from "vitest";
import { adminRole, safeAdminNext } from "./allowlist";

describe("admin allowlist", () => {
  it("accepts Carl, Laszlo, and the testing Gmail account", () => {
    expect(adminRole("music@daddybailando.de")).toBe("owner");
    expect(adminRole("MKL@etik.com")).toBe("owner");
    expect(adminRole("DaddyBailando@gmail.com")).toBe("owner");
    expect(adminRole("carl@example.com")).toBeNull();
    expect(adminRole("")).toBeNull();
  });

  it("keeps email links inside the admin password and sign-in pages", () => {
    expect(safeAdminNext("/admin/set-password")).toBe("/admin/set-password");
    expect(safeAdminNext("/admin")).toBe("/admin");
    expect(safeAdminNext("/admin/mfa")).toBe("/admin/mfa");
    expect(safeAdminNext("/reset-password")).toBe("/admin/set-password");
    expect(safeAdminNext("https://evil.example")).toBe("/admin/set-password");
  });
});
