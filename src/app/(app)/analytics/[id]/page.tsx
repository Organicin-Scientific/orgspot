import { notFound } from "next/navigation";
import { parseRecipientFilter } from "@/lib/analytics";
import { getCampaign } from "@/server/campaigns/repo";
import { CampaignDetail } from "./campaign-detail";

export const metadata = { title: "Update analytics" };

export default async function CampaignPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const campaign = await getCampaign(id);
  if (!campaign) notFound();
  const initialFilter = parseRecipientFilter({ status: sp.status, engagement: sp.engagement });
  return <CampaignDetail initial={campaign} initialFilter={initialFilter} initialRecipientQ={sp.q ?? ""} />;
}
