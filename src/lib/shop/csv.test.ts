import { describe, expect, it } from "vitest";
import { csvCell, csvRow } from "./csv";

describe("csv (FR-SHOP-13)", () => {
  it("quotes commas and doubles quotes", () => {
    expect(csvCell('Hello, "world"')).toBe('"Hello, ""world"""');
  });

  it("guards spreadsheet formula starters", () => {
    expect(csvCell("=CMD()")).toBe("'=CMD()");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("-total")).toBe("'-total");
    expect(csvCell("@sum")).toBe("'@sum");
  });

  it("joins a row", () => {
    expect(csvRow(["a", 2, null, "b,c"])).toBe('a,2,,"b,c"');
  });
});
