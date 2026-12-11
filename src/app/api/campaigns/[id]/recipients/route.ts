import { listRecipients } from "@/server/campaigns/repo";
import { recipientListQuery } from "@/server/campaigns/recipient-query";
import { ok, withAdmin } from "@/server/http/handler";

export const GET = withAdmin<{ id: string }>(async ({ req, params }) => {
  const q = recipientListQuery.parse(Object.fromEntries(req.nextUrl.searchParams));
  return ok(
    await listRecipients(params.id, {
      status: q.status,
      engagement: q.engagement,
      q: q.q,
      cursor: q.cursor,
      limit: q.limit,
    }),
  );
});
