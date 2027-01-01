import type { BlockNode, DocNode, InlineNode } from "./schema";
import { PROMPT_OPEN } from "./template";

/** Starter lines for the opening pull quote. Attribution uses " - Name", matching past updates. */
export const OPENING_QUOTE_SUGGESTIONS = [
  "The impediment to action advances action. What stands in the way becomes the way. - Marcus Aurelius",
  "We have to do the impossible, but it is possible. - Kevin Garnett",
  "It's far better to buy a wonderful company at a fair price than a fair company at a wonderful price. - Warren Buffett",
  "If you're going through hell, keep going. - Winston Churchill",
  "In the middle of difficulty lies opportunity. - Albert Einstein",
  "The best way to predict the future is to invent it. - Alan Kay",
  "Nothing in life is to be feared, it is only to be understood. - Marie Curie",
  "Simplicity is the ultimate sophistication. - Leonardo da Vinci",
  "Be of good cheer about development and show yourself generous; for you are the sort of man who has those qualities by nature. - Marcus Aurelius",
  "The only way to do great work is to love what you do. - Steve Jobs",
] as const;

function inlinePlain(nodes: InlineNode[] | undefined): string {
  return (nodes ?? []).map((n) => (n.type === "text" ? n.text : "")).join("");
}

/** Plain text of the document's first pull quote, or null when absent or still a template prompt. */
export function openingQuoteFromDoc(doc: DocNode): string | null {
  const block = doc.content?.find((n): n is BlockNode & { type: "pullQuote" } => n.type === "pullQuote");
  if (!block) return null;
  const text = inlinePlain(block.content).replace(/\s+/g, " ").trim();
  if (!text || text.includes(PROMPT_OPEN)) return null;
  return text;
}

export function normalizeOpeningQuoteKey(text: string): string {
  return text.replace(/\s+/g, " ").trim().toLowerCase();
}

export type SuggestionRow = { text: string; usedBefore: boolean };

/** Filter suggestions and mark which keys already appeared on sent updates. */
export function openingQuoteSuggestions(used: readonly string[]): SuggestionRow[] {
  const usedKeys = new Set(used.map(normalizeOpeningQuoteKey));
  const out: SuggestionRow[] = [];
  const seen = new Set<string>();
  for (const text of OPENING_QUOTE_SUGGESTIONS) {
    const key = normalizeOpeningQuoteKey(text);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ text, usedBefore: usedKeys.has(key) });
  }
  for (const text of used) {
    const key = normalizeOpeningQuoteKey(text);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ text, usedBefore: true });
  }
  return out;
}