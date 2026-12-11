import { describe, expect, it } from "vitest";
import {
  aggregateStats,
  campaignRates,
  deliveryComposition,
  filterCount,
  filterLabel,
  formatRate,
  investigationRows,
  parseRecipientFilter,
  recipientListSearchParams,
  ratio,
} from "../../src/lib/analytics";
import type { CampaignStats } from "../../src/lib/types";

function stats(partial: Partial<CampaignStats>): CampaignStats {
  return {
    selected: 0,
    eligible: 0,
    excluded: 0,
    accepted: 0,
    delivered: 0,
    bounced: 0,
    complained: 0,
    failed: 0,
    skipped: 0,
    unsubscribed: 0,
    opened: 0,
    clicked: 0,
    ...partial,
  };
}

describe("ratio", () => {
  it("returns null when denominator is 0", () => {
    expect(ratio(1, 0)).toBeNull();
    expect(ratio(0, 0)).toBeNull();
  });

  it("returns null for non-finite inputs", () => {
    expect(ratio(Number.NaN, 1)).toBeNull();
    expect(ratio(1, Number.NaN)).toBeNull();
  });

  it("clamps result to [0, 1]", () => {
    expect(ratio(5, 10)).toBe(0.5);
    expect(ratio(-1, 10)).toBe(0);
    expect(ratio(15, 10)).toBe(1);
  });
});

describe("campaignRates", () => {
  it("uses accepted as denominator for delivery and bounce rates", () => {
    const r = campaignRates(stats({ accepted: 100, delivered: 40, bounced: 5, complained: 2, opened: 10, clicked: 3 }));
    expect(r.deliveryRate).toBe(0.4);
    expect(r.bounceRate).toBe(0.05);
  });

  it("uses delivered as denominator for complaint, open, and click rates", () => {
    const r = campaignRates(stats({ accepted: 100, delivered: 50, complained: 5, opened: 10, clicked: 5 }));
    expect(r.complaintRate).toBe(0.1);
    expect(r.openRate).toBe(0.2);
    expect(r.clickRate).toBe(0.1);
  });

  it("returns null rates when denominators are 0", () => {
    const r = campaignRates(stats({ accepted: 0, delivered: 0, opened: 1 }));
    expect(r.deliveryRate).toBeNull();
    expect(r.openRate).toBeNull();
  });
});

describe("aggregateStats", () => {
  it("sums fields then combined rates match totals (not average of per-campaign rates)", () => {
    const a = stats({ accepted: 10, delivered: 10 });
    const b = stats({ accepted: 90, delivered: 45 });
    const total = aggregateStats([a, b]);
    expect(total.accepted).toBe(100);
    expect(total.delivered).toBe(55);
    const rates = campaignRates(total);
    expect(rates.deliveryRate).toBe(0.55);
    const avgOfRates = (campaignRates(a).deliveryRate! + campaignRates(b).deliveryRate!) / 2;
    expect(avgOfRates).toBe(0.75);
    expect(rates.deliveryRate).not.toBe(avgOfRates);
  });
});

describe("formatRate", () => {
  it("formats null as em dash", () => {
    expect(formatRate(null)).toBe("—");
  });

  it("formats 0.5 as one decimal percent", () => {
    expect(formatRate(0.5)).toBe("50.0%");
  });

  it("formats zero ratio as integer percent", () => {
    expect(formatRate(0)).toBe("0%");
  });

  it("formats values at or above 99.95% as integer percent", () => {
    expect(formatRate(0.9995)).toBe("100%");
  });

  it("formats typical values below 99.95% with one decimal", () => {
    expect(formatRate(0.333)).toBe("33.3%");
  });
});

describe("deliveryComposition", () => {
  it("returns zero shares when nothing was accepted", () => {
    const segs = deliveryComposition(stats({}));
    expect(segs.every((s) => s.share === 0 && s.value === 0)).toBe(true);
    expect(segs.find((s) => s.id === "other")).toBeUndefined();
  });

  it("computes shares of accepted and leftover other", () => {
    const segs = deliveryComposition(
      stats({ accepted: 100, delivered: 80, bounced: 5, failed: 2, complained: 1 }),
    );
    expect(segs.find((s) => s.id === "delivered")).toMatchObject({ value: 80, share: 0.8 });
    expect(segs.find((s) => s.id === "bounced")).toMatchObject({ value: 5, share: 0.05 });
    expect(segs.find((s) => s.id === "other")).toMatchObject({ value: 12, share: 0.12 });
  });

  it("omits other when outcomes fully account for accepted", () => {
    const segs = deliveryComposition(
      stats({ accepted: 100, delivered: 90, bounced: 5, failed: 3, complained: 2 }),
    );
    expect(segs.find((s) => s.id === "other")).toBeUndefined();
  });

  it("maps each segment to a drill-down filter", () => {
    const delivered = deliveryComposition(stats({ accepted: 10, delivered: 10 })).find((s) => s.id === "delivered");
    expect(delivered?.filter).toEqual({ type: "status", status: "delivered" });
  });
});

describe("investigationRows", () => {
  it("includes bounce and engagement with shares of accepted", () => {
    const rows = investigationRows(
      stats({ accepted: 200, delivered: 190, bounced: 8, failed: 2, opened: 95, clicked: 19 }),
    );
    expect(rows.map((r) => r.label)).toEqual(["Delivered", "Bounced", "Failed", "Opened", "Clicked"]);
    expect(rows.map((r) => r.share)).toEqual([0.95, 0.04, 0.01, 0.475, 0.095]);
    expect(rows.find((r) => r.label === "Opened")?.filter).toEqual({ type: "engagement", engagement: "opened" });
  });
});

describe("parseRecipientFilter", () => {
  it("parses status and engagement; engagement wins when both set", () => {
    expect(parseRecipientFilter({ status: "bounced" })).toEqual({ type: "status", status: "bounced" });
    expect(parseRecipientFilter({ engagement: "opened" })).toEqual({ type: "engagement", engagement: "opened" });
    expect(parseRecipientFilter({ status: "delivered", engagement: "clicked" })).toEqual({
      type: "engagement",
      engagement: "clicked",
    });
    expect(parseRecipientFilter({ status: "nope" })).toEqual({ type: "all" });
  });
});

describe("recipientListSearchParams", () => {
  it("includes status filter and trimmed search query", () => {
    const p = recipientListSearchParams({ type: "status", status: "delivered" }, "  acme ");
    expect(p.get("status")).toBe("delivered");
    expect(p.get("q")).toBe("acme");
  });

  it("omits empty search", () => {
    const p = recipientListSearchParams({ type: "all" }, "   ");
    expect(p.toString()).toBe("");
  });
});

describe("filterLabel / filterCount", () => {
  it("labels filters and pulls matching stats counts", () => {
    const s = stats({ delivered: 40, bounced: 3, opened: 12 });
    expect(filterLabel({ type: "status", status: "delivered" })).toBe("Delivered");
    expect(filterLabel({ type: "engagement", engagement: "opened" })).toBe("Opened");
    expect(filterCount({ type: "status", status: "bounced" }, s)).toBe(3);
    expect(filterCount({ type: "engagement", engagement: "opened" }, s)).toBe(12);
    expect(filterCount({ type: "all" }, s)).toBeNull();
  });
});
