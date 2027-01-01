import { listUsedOpeningQuotes } from "@/server/db/opening-quotes";
import { openingQuoteSuggestions } from "@/lib/content/opening-quotes";
import { ok, withAdmin } from "@/server/http/handler";

export const GET = withAdmin(async () => {
  const used = await listUsedOpeningQuotes();
  return ok({ used, suggestions: openingQuoteSuggestions(used) });
});