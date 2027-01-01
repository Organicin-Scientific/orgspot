import { describe, expect, it } from "vitest";
import {
  openingQuoteFromDoc,
  openingQuoteSuggestions,
  normalizeOpeningQuoteKey,
} from "@/lib/content/opening-quotes";
import { starterDocument } from "@/lib/content/template";

describe("openingQuoteFromDoc", () => {
  it("returns null for the unfilled template prompt", () => {
    expect(openingQuoteFromDoc(starterDocument())).toBeNull();
  });

  it("reads the first pull quote when filled", () => {
    const doc = starterDocument();
    const quote = doc.content![0]!;
    if (quote.type !== "pullQuote") throw new Error("expected pull quote");
    quote.content = [{ type: "text", text: "Keep going. - Winston Churchill" }];
    expect(openingQuoteFromDoc(doc)).toBe("Keep going. - Winston Churchill");
  });
});

describe("openingQuoteSuggestions", () => {
  it("marks quotes that match a prior send", () => {
    const used = ["If you're going through hell, keep going. - Winston Churchill"];
    const rows = openingQuoteSuggestions(used);
    const winston = rows.find((r) => normalizeOpeningQuoteKey(r.text).includes("winston churchill"));
    expect(winston?.usedBefore).toBe(true);
    const fresh = rows.some((r) => !r.usedBefore);
    expect(fresh).toBe(true);
  });
});