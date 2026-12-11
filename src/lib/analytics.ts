import { RECIPIENT_STATUSES, type CampaignStats, type RecipientStatus } from "./types";

export interface CampaignRates {
  /** delivered / accepted */
  deliveryRate: number | null;
  /** bounced / accepted */
  bounceRate: number | null;
  /** complained / delivered */
  complaintRate: number | null;
  /** unique opens / delivered */
  openRate: number | null;
  /** unique clicks / delivered */
  clickRate: number | null;
}

/** How the recipients table is filtered from analytics drill-downs. */
export type RecipientListFilter =
  | { type: "all" }
  | { type: "status"; status: RecipientStatus }
  | { type: "engagement"; engagement: "opened" | "clicked" };

export const ENGAGEMENT_FILTERS = ["opened", "clicked"] as const;
export type EngagementFilter = (typeof ENGAGEMENT_FILTERS)[number];

export interface CompositionSegment {
  id: "delivered" | "bounced" | "failed" | "complained" | "other";
  label: string;
  value: number;
  /** Share of accepted for bar width, 0..1. */
  share: number;
  filter: RecipientListFilter;
}

/**
 * Outcome mix for a campaign's accepted messages. Counts can briefly overlap when a
 * recipient delivers then bounces (both unique timestamps stay); "other" is the
 * remainder of accepted not yet accounted for by those outcomes.
 */
export function deliveryComposition(s: CampaignStats): CompositionSegment[] {
  const base = s.accepted;
  const accounted = s.delivered + s.bounced + s.failed + s.complained;
  const other = Math.max(0, base - accounted);
  const denom = Math.max(base, accounted);
  const rows: Array<Omit<CompositionSegment, "share">> = [
    { id: "delivered", label: "Delivered", value: s.delivered, filter: { type: "status", status: "delivered" } },
    { id: "bounced", label: "Bounced", value: s.bounced, filter: { type: "status", status: "bounced" } },
    { id: "failed", label: "Failed", value: s.failed, filter: { type: "status", status: "failed" } },
    {
      id: "complained",
      label: "Spam complaints",
      value: s.complained,
      filter: { type: "status", status: "complained" },
    },
    { id: "other", label: "In progress / other", value: other, filter: { type: "status", status: "accepted" } },
  ];
  return rows
    .filter((r) => r.id !== "other" || r.value > 0)
    .map((r) => ({ ...r, share: denom > 0 ? Math.min(1, r.value / denom) : 0 }));
}

export interface InvestigationRow {
  label: string;
  value: number;
  /** Share of accepted (or eligible when nothing accepted yet). */
  share: number;
  filter: RecipientListFilter;
}

/** Delivered / bounced / failed plus engagement — clickable rows for drill-down. */
export function investigationRows(s: CampaignStats): InvestigationRow[] {
  const base = s.accepted || s.eligible;
  const steps: Array<{ label: string; value: number; filter: RecipientListFilter }> = [
    { label: "Delivered", value: s.delivered, filter: { type: "status", status: "delivered" } },
    { label: "Bounced", value: s.bounced, filter: { type: "status", status: "bounced" } },
    { label: "Failed", value: s.failed, filter: { type: "status", status: "failed" } },
    { label: "Opened", value: s.opened, filter: { type: "engagement", engagement: "opened" } },
    { label: "Clicked", value: s.clicked, filter: { type: "engagement", engagement: "clicked" } },
  ];
  return steps.map((step) => ({
    ...step,
    share: base > 0 ? Math.min(1, step.value / base) : 0,
  }));
}

export function filterLabel(filter: RecipientListFilter): string {
  if (filter.type === "all") return "All recipients";
  if (filter.type === "engagement") return filter.engagement === "opened" ? "Opened" : "Clicked";
  return filter.status.replace(/_/g, " ").replace(/^\w/, (m) => m.toUpperCase());
}

export function filterCount(filter: RecipientListFilter, s: CampaignStats): number | null {
  if (filter.type === "all") return null;
  if (filter.type === "engagement") return filter.engagement === "opened" ? s.opened : s.clicked;
  const map: Partial<Record<RecipientStatus, keyof CampaignStats>> = {
    accepted: "accepted",
    delivered: "delivered",
    bounced: "bounced",
    complained: "complained",
    failed: "failed",
    skipped: "skipped",
  };
  const key = map[filter.status];
  return key ? s[key] : null;
}

export function parseRecipientFilter(sp: {
  status?: string | null;
  engagement?: string | null;
}): RecipientListFilter {
  const engagement = sp.engagement;
  if (engagement === "opened" || engagement === "clicked") {
    return { type: "engagement", engagement };
  }
  const status = sp.status;
  if (status && (RECIPIENT_STATUSES as readonly string[]).includes(status)) {
    return { type: "status", status: status as RecipientStatus };
  }
  return { type: "all" };
}

export function filterToSearchParams(filter: RecipientListFilter): URLSearchParams {
  const p = new URLSearchParams();
  if (filter.type === "status") p.set("status", filter.status);
  if (filter.type === "engagement") p.set("engagement", filter.engagement);
  return p;
}

/** Recipient list/export query string from drill-down filter plus optional name search. */
export function recipientListSearchParams(filter: RecipientListFilter, q?: string): URLSearchParams {
  const p = filterToSearchParams(filter);
  const term = q?.trim();
  if (term) p.set("q", term);
  return p;
}

export const RATE_DEFINITIONS: Record<keyof CampaignRates, string> = {
  deliveryRate: "Recipients with a delivered event ÷ messages accepted by the email provider",
  bounceRate: "Recipients with a bounce ÷ messages accepted by the email provider",
  complaintRate: "Recipients who marked the email as spam ÷ delivered recipients",
  openRate: "Recipients with at least one recorded open ÷ delivered recipients",
  clickRate: "Recipients with at least one recorded click ÷ delivered recipients",
};

export function ratio(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return null;
  return Math.min(1, Math.max(0, numerator / denominator));
}

export function campaignRates(s: CampaignStats): CampaignRates {
  return {
    deliveryRate: ratio(s.delivered, s.accepted),
    bounceRate: ratio(s.bounced, s.accepted),
    complaintRate: ratio(s.complained, s.delivered),
    openRate: ratio(s.opened, s.delivered),
    clickRate: ratio(s.clicked, s.delivered),
  };
}

/** Sum stats across campaigns, then compute rates from the totals (not an average of rates). */
export function aggregateStats(list: CampaignStats[]): CampaignStats {
  const total: CampaignStats = {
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
  };
  for (const s of list) {
    for (const k of Object.keys(total) as (keyof CampaignStats)[]) total[k] += s[k] ?? 0;
  }
  return total;
}

export function formatRate(r: number | null): string {
  if (r === null) return "—";
  const pct = r * 100;
  return `${pct >= 99.95 || pct === 0 ? pct.toFixed(0) : pct.toFixed(1)}%`;
}
