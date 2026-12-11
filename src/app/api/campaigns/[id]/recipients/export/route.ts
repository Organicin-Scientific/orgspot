import { csvSafe } from "@/lib/import";
import { audit } from "@/server/audit";
import { getCampaign, iterateRecipients } from "@/server/campaigns/repo";
import { recipientExportQuery } from "@/server/campaigns/recipient-query";
import { notFound } from "@/server/http/errors";
import { withAdmin } from "@/server/http/handler";

const HEADER = [
  "First name",
  "Last name",
  "Email",
  "Organization",
  "Status",
  "Queued at",
  "Accepted at",
  "Delivered at",
  "Bounced at",
  "Failed at",
  "Opened at",
  "Clicked at",
  "Unsubscribed at",
  "Last error",
  "Send attempts",
];

function slug(title: string, id: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return base || id.slice(0, 12);
}

export const GET = withAdmin<{ id: string }>(
  async ({ req, params, session }) => {
    const q = recipientExportQuery.parse(Object.fromEntries(req.nextUrl.searchParams));
    const campaign = await getCampaign(params.id);
    if (!campaign) throw notFound("Campaign not found");

    const encoder = new TextEncoder();
    let count = 0;
    const stream = new ReadableStream({
      async start(controller) {
        controller.enqueue(encoder.encode("\uFEFF" + HEADER.join(",") + "\r\n"));
        for await (const r of iterateRecipients(params.id, { status: q.status, engagement: q.engagement, q: q.q })) {
          const row = [
            r.firstName,
            r.lastName,
            r.email,
            r.organization,
            r.status,
            r.queuedAt,
            r.acceptedAt ?? "",
            r.deliveredAt ?? "",
            r.bouncedAt ?? "",
            r.failedAt ?? "",
            r.openedAt ?? "",
            r.clickedAt ?? "",
            r.unsubscribedAt ?? "",
            r.lastError ?? "",
            String(r.attempts),
          ].map(csvSafe);
          controller.enqueue(encoder.encode(row.join(",") + "\r\n"));
          count++;
        }
        controller.close();
        const filterSummary = [
          q.engagement ? `engagement=${q.engagement}` : q.status ? `status=${q.status}` : "all",
          q.q?.trim() ? `q=${q.q.trim()}` : null,
        ]
          .filter(Boolean)
          .join(",");
        await audit({
          actorEmail: session.email,
          action: "campaign.recipients.export",
          resourceType: "campaign",
          resourceId: campaign.id,
          summary: `Exported ${count} recipients (${filterSummary}) from “${campaign.title || campaign.subject}”`,
          metadata: { count, filter: filterSummary },
        });
      },
    });

    const date = new Date().toISOString().slice(0, 10);
    const filterPart = q.engagement ? `-${q.engagement}` : q.status ? `-${q.status}` : "";
    const filename = `recipients-${slug(campaign.title || campaign.subject, campaign.id)}${filterPart}-${date}.csv`;
    return new Response(stream, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  },
  { rateLimit: "export" },
);
