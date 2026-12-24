import { describe, expect, it } from "vitest";
import { canDeleteOrArchiveSongs } from "./song-destructive";

describe("song destructive action access", () => {
  it("allows only Carl and Laszlo", () => {
    expect(canDeleteOrArchiveSongs("music@daddybailando.de")).toBe(true);
    expect(canDeleteOrArchiveSongs("MKL@ETIK.COM")).toBe(true);
    expect(canDeleteOrArchiveSongs("daddybailando@gmail.com")).toBe(false);
    expect(canDeleteOrArchiveSongs("other@example.com")).toBe(false);
  });
});
