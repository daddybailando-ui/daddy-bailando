import { describe, expect, it } from "vitest";
import type { OrderView } from "@/lib/data/orders";
import { renderEmail, escapeHtml } from "./layout";
import { buildOrderEmail, orderPageUrl, type OrderEmailContext, type Translate } from "./order-emails";

/** Returns the key and the values so the test sees which words and numbers went where. */
const t: Translate = (key, values) => (values ? `${key}(${Object.entries(values).map(([k, v]) => `${k}=${v}`).join(",")})` : key);

const ctx: OrderEmailContext = {
  t,
  siteUrl: "https://example.com",
  seller: { name: "Daddy Bailando", address: "Musterstrasse 1, Berlin", vatId: "DE123456789" },
  vatRatePercent: 19,
  delivery: { expiryDays: 7, limit: 5 },
};

const order: OrderView = {
  id: "a1b2c3d4-0000-4000-8000-000000000000",
  number: "DB-20261104-A1B2C3",
  token: "T".repeat(43),
  status: "paid",
  email: "buyer@example.com",
  provider: "stripe",
  providerOrderId: "cs_1",
  providerCaptureId: "pi_1",
  locale: "de",
  createdAt: new Date("2026-11-04T10:00:00Z"),
  amountCents: 149,
  vatCents: 24,
  netCents: 125,
  currency: "EUR",
  album: null,
  items: [
    {
      itemId: "i1",
      songId: "s1",
      slug: "island-reggae",
      title: "Island <Reggae>",
      coverKey: null,
      format: "m4a",
      priceCents: 149,
      download: { token: "D".repeat(43), expiresAt: new Date("2026-11-11T10:00:00Z"), downloadsLeft: 5, usable: true },
    },
  ],
};

describe("order emails (FR-SHOP-08, FR-SHOP-10, FR-SHOP-12)", () => {
  it("links to the private order page in the buyer's language", () => {
    expect(orderPageUrl("https://example.com", order)).toBe(`https://example.com/de/orders/${"T".repeat(43)}`);
    expect(orderPageUrl("https://example.com", { ...order, locale: "en" })).toBe(`https://example.com/orders/${"T".repeat(43)}`);
  });

  it("the receipt has order number, date, price lines, VAT, total and seller details (FR-SHOP-12)", () => {
    const email = buildOrderEmail("receipt", order, ctx);
    expect(email.lang).toBe("de");
    expect(email.heading).toBe("receiptHeading");
    expect(email.button?.url).toBe(`https://example.com/de/orders/${"T".repeat(43)}`);
    expect(email.links).toEqual([
      { label: "downloadLabel(title=Island <Reggae>,format=M4A)", url: `https://example.com/download/${"D".repeat(43)}` },
    ]);
    const rows = email.table?.rows ?? [];
    expect(rows.map((row) => row.label)).toEqual([
      "orderNumber",
      "orderDate",
      "paidWith",
      "Island <Reggae> (M4A)",
      "net",
      "vatIncluded(rate=19)",
      "total",
    ]);
    expect(rows[0]?.value).toBe("DB-20261104-A1B2C3");
    expect(rows[1]?.value).toMatch(/4\. November 2026/);
    // Prices are euros in every language (FR-SHOP-16).
    expect(rows[3]?.value).toMatch(/1,49\s€/);
    expect(rows[5]?.value).toMatch(/0,24\s€/);
    expect(rows[6]?.value).toMatch(/1,49\s€/);
    expect(email.footer[0]).toBe("seller(seller=Daddy Bailando, Musterstrasse 1, Berlin, vatId(id=DE123456789))");
  });

  it("shows a purchased album as one EUR total while retaining links for every track", () => {
    const albumOrder: OrderView = {
      ...order,
      album: { slug: "test-album", title: "Test Album" },
      amountCents: 990,
      vatCents: 158,
      netCents: 832,
      items: [
        { ...order.items[0]!, priceCents: 495 },
        {
          ...order.items[0]!,
          itemId: "i2",
          songId: "s2",
          title: "Second Track",
          priceCents: 495,
          download: { token: "E".repeat(43), expiresAt: new Date("2026-11-11T10:00:00Z"), downloadsLeft: 5, usable: true },
        },
      ],
    };
    const email = buildOrderEmail("receipt", albumOrder, ctx);
    expect(email.table?.rows.map((row) => row.label)).toContain("albumPurchaseLine(title=Test Album)");
    expect(email.table?.rows.map((row) => row.label)).not.toContain("Island <Reggae> (M4A)");
    expect(email.links).toHaveLength(2);
  });

  it("shows VAT as an added line for orders where the buyer pays it on top, and leaves out missing seller details", () => {
    const email = buildOrderEmail("receipt", { ...order, amountCents: 177, vatCents: 28, netCents: 149 }, {
      ...ctx,
      seller: { name: "Daddy Bailando", address: null, vatId: null },
    });
    expect(email.table?.rows.map((row) => row.label)).toContain("vat(rate=19)");
    expect(email.footer[0]).toBe("seller(seller=Daddy Bailando)");
  });

  it("states how long the links work", () => {
    const email = buildOrderEmail("receipt", order, ctx);
    expect(email.paragraphs).toContain("linkValidity(days=7,limit=5)");
  });

  it("the new-link email has the fresh links and no receipt table (FR-SHOP-10)", () => {
    const email = buildOrderEmail("new-link", order, ctx);
    expect(email.heading).toBe("newLinkHeading");
    expect(email.table).toBeUndefined();
    expect(email.links).toHaveLength(1);
  });

  it("leaves out links that no longer work", () => {
    const expired: OrderView = {
      ...order,
      items: order.items.map((item) => ({ ...item, download: item.download ? { ...item.download, usable: false } : null })),
    };
    expect(buildOrderEmail("new-link", expired, ctx).links).toEqual([]);
  });

  it("renders safe HTML and a plain-text version", () => {
    const tokens = { bg: "#000001", surface: "#000002", text: "#000003", soft: "#000004", accent: "#000005" };
    const { html, text } = renderEmail(buildOrderEmail("receipt", order, ctx), tokens);
    expect(html).toContain('lang="de"');
    expect(html).toContain("Island &lt;Reggae&gt;");
    expect(html).not.toContain("Island <Reggae>");
    expect(html).toContain("#000005");
    expect(html).toContain(`href="https://example.com/download/${"D".repeat(43)}"`);
    expect(text).toContain("receiptHeading");
    expect(text).toContain(`https://example.com/de/orders/${"T".repeat(43)}`);
    expect(text).toContain("orderNumber: DB-20261104-A1B2C3");
  });

  it("never turns a non-web address into a link", () => {
    const tokens = { bg: "#000001", surface: "#000002", text: "#000003", soft: "#000004", accent: "#000005" };
    const { html } = renderEmail(
      { lang: "en", heading: "x", paragraphs: [], button: { label: "go", url: "javascript:alert(1)" }, footer: [] },
      tokens,
    );
    expect(html).not.toContain("javascript:");
    expect(escapeHtml(`"&'<>`)).toBe("&quot;&amp;&#39;&lt;&gt;");
  });
});
