import { describe, expect, it } from "vitest";
import { OPENING_QUOTE_SUGGESTIONS } from "@/lib/content/opening-quotes";
import { splitQuoteAttribution } from "@/lib/app-onboarding";

describe("splitQuoteAttribution", () => {
  it("splits on the last em dash attribution", () => {
    const text = OPENING_QUOTE_SUGGESTIONS[0];
    const { quote, attribution } = splitQuoteAttribution(text);
    expect(attribution).toBe("Marcus Aurelius");
    expect(quote).toContain("impediment to action");
  });

  it("returns the full string when there is no attribution", () => {
    expect(splitQuoteAttribution("Just a line.")).toEqual({ quote: "Just a line.", attribution: null });
  });
});