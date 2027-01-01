import "server-only";
import { openingQuoteFromDoc, normalizeOpeningQuoteKey } from "@/lib/content/opening-quotes";
import { updatesCol, toUpdate } from "./updates";

/** Distinct opening quotes from recent sent updates, newest first. */
export async function listUsedOpeningQuotes(limit = 40): Promise<string[]> {
  const snap = await updatesCol().where("status", "==", "sent").orderBy("updatedAt", "desc").limit(limit).get();
  const out: string[] = [];
  const seen = new Set<string>();
  for (const doc of snap.docs) {
    const text = openingQuoteFromDoc(toUpdate(doc).content);
    if (!text) continue;
    const key = normalizeOpeningQuoteKey(text);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
}