import { describe, expect, it } from "vitest";
import { accountInitial, accountLabel, safeAvatarUrl } from "./display-name";

describe("accountLabel", () => {
  it("uses only the first word of the account name", () => {
    expect(accountLabel("Carl Bausch", "carl@example.com")).toBe("Carl");
    expect(accountLabel("  Ada  Lovelace  ", "ada@example.com")).toBe("Ada");
  });

  it("uses the email before @ when there is no name", () => {
    expect(accountLabel(null, "radio@example.com")).toBe("Radio");
    expect(accountLabel("   ", "daddy.fan@example.com")).toBe("Daddy.fan");
  });

  it("returns nothing when both are missing", () => {
    expect(accountLabel(null, null)).toBe("");
  });
});

describe("accountInitial", () => {
  it("takes the first letter", () => {
    expect(accountInitial("Carl")).toBe("C");
    expect(accountInitial("über")).toBe("Ü");
  });
});

describe("safeAvatarUrl", () => {
  it("keeps https pictures and drops anything else", () => {
    expect(safeAvatarUrl("https://lh3.googleusercontent.com/a/photo")).toBe("https://lh3.googleusercontent.com/a/photo");
    expect(safeAvatarUrl("http://example.com/a.png")).toBeNull();
    expect(safeAvatarUrl("not a url")).toBeNull();
  });
});
