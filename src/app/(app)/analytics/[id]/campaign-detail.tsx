"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileDown,
  FlaskConical,
  Loader2,
  Mail,
  Search,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { PageBody, PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { TrackingNote } from "@/components/tracking-note";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, errorMessage } from "@/lib/api-client";
import {
  campaignRates,
  deliveryComposition,
  filterCount,
  filterLabel,
  recipientListSearchParams,
  formatRate,
  investigationRows,
  RATE_DEFINITIONS,
  type CampaignRates,
  type RecipientListFilter,
} from "@/lib/analytics";
import { formatDateTime, formatNumber, fullName } from "@/lib/format";
import {
  RECIPIENT_STATUSES,
  type Campaign,
  type CampaignRecipient,
  type EmailEvent,
  type ExcludedRecipient,
  type Page,
  type RecipientStatus,
} from "@/lib/types";

const ACTIVE = new Set(["queued", "sending"]);
const ALL = "__all";

const SEGMENT_TONE: Record<string, string> = {
  delivered: "bg-brand",
  bounced: "bg-destructive",
  failed: "bg-amber-600 dark:bg-warning",
  complained: "bg-orange-500",
  other: "bg-muted-foreground/40",
};

const EVENT_LABEL: Record<string, string> = {
  sent: "Accepted by provider",
  delivered: "Delivered",
  delivery_delayed: "Delivery delayed",
  bounced: "Bounced",
  complained: "Marked as spam",
  opened: "Opened",
  clicked: "Clicked a link",
  failed: "Failed",
  suppressed: "Suppressed by provider",
};

interface Detail {
  campaign: Campaign;
  rates: CampaignRates;
  excluded: ExcludedRecipient[];
  delivery: { live: boolean; provider: string };
}

function filtersEqual(a: RecipientListFilter, b: RecipientListFilter): boolean {
  if (a.type !== b.type) return false;
  if (a.type === "all" || b.type === "all") return true;
  if (a.type === "status" && b.type === "status") return a.status === b.status;
  if (a.type === "engagement" && b.type === "engagement") return a.engagement === b.engagement;
  return false;
}

function selectValue(filter: RecipientListFilter): string {
  if (filter.type === "all") return ALL;
  if (filter.type === "engagement") return `engagement:${filter.engagement}`;
  return filter.status;
}

function parseSelectValue(v: string): RecipientListFilter {
  if (v === ALL) return { type: "all" };
  if (v === "engagement:opened") return { type: "engagement", engagement: "opened" };
  if (v === "engagement:clicked") return { type: "engagement", engagement: "clicked" };
  return { type: "status", status: v as RecipientStatus };
}

export function CampaignDetail({
  initial,
  initialFilter = { type: "all" },
  initialRecipientQ = "",
}: {
  initial: Campaign;
  initialFilter?: RecipientListFilter;
  initialRecipientQ?: string;
}) {
  const [detail, setDetail] = useState<Detail>({
    campaign: initial,
    rates: campaignRates(initial.stats),
    excluded: [],
    delivery: { live: true, provider: "" },
  });
  const [emailOpen, setEmailOpen] = useState(false);
  const [filter, setFilter] = useState<RecipientListFilter>(initialFilter);
  const [recipientQ, setRecipientQ] = useState(initialRecipientQ);
  const [debouncedRecipientQ, setDebouncedRecipientQ] = useState(initialRecipientQ.trim());
  const recipientsRef = useRef<HTMLDivElement>(null);
  const c = detail.campaign;
  const s = c.stats;
  const inProgress = ACTIVE.has(c.status);

  const [tick, setTick] = useState(0);
  const [resuming, setResuming] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api<Detail>(`/api/campaigns/${initial.id}`)
      .then((d) => !cancelled && setDetail(d))
      .catch((err) => !cancelled && toast.error(errorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [initial.id, tick]);

  useEffect(() => {
    if (!inProgress) return;
    const t = setInterval(() => setTick((n) => n + 1), 5000);
    return () => clearInterval(t);
  }, [inProgress]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedRecipientQ(recipientQ.trim()), 250);
    return () => clearTimeout(t);
  }, [recipientQ]);

  useEffect(() => {
    const params = recipientListSearchParams(filter, debouncedRecipientQ);
    const qs = params.toString();
    const url = qs ? `/analytics/${initial.id}?${qs}` : `/analytics/${initial.id}`;
    window.history.replaceState(null, "", url);
  }, [filter, debouncedRecipientQ, initial.id]);

  const applyFilter = useCallback((next: RecipientListFilter, scroll = true) => {
    setFilter(next);
    if (scroll) {
      requestAnimationFrame(() => {
        recipientsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }, []);

  async function resumeSending() {
    setResuming(true);
    try {
      await api("/api/internal/worker", { method: "POST", body: {} });
      setTick((n) => n + 1);
      toast.success("Send queue processed");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setResuming(false);
    }
  }

  const processed = s.accepted + s.failed + s.skipped;
  const progress = s.eligible ? Math.round((processed / s.eligible) * 100) : 0;
  const r = detail.rates;
  const composition = deliveryComposition(s);
  const rows = investigationRows(s);

  return (
    <>
      <PageHeader
        title={c.title || c.subject}
        description={`“${c.subject}” · ${c.approval ? `approved ${formatDateTime(c.approval.approvedAt)} by ${c.approval.approvedBy}` : "not approved"}`}
        actions={
          <>
            <StatusBadge status={c.status} />
            <Button variant="outline" size="sm" onClick={() => setEmailOpen(true)}>
              <Mail /> View email
            </Button>
            {c.pdfDelivery !== "none" && (
              <Button asChild variant="outline" size="sm">
                <a href={`/api/campaigns/${c.id}/pdf`} target="_blank" rel="noreferrer">
                  <FileDown /> PDF
                </a>
              </Button>
            )}
            <Button asChild variant="ghost" size="sm">
              <Link href={`/updates/${c.updateId}`}>
                <ExternalLink /> Source update
              </Link>
            </Button>
          </>
        }
      >
        <Link href="/analytics" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          <ChevronLeft className="size-3" /> Analytics
        </Link>
      </PageHeader>
      <PageBody>
        {!detail.delivery.live && detail.delivery.provider && (
          <Alert>
            <FlaskConical />
            <AlertDescription>Sandbox environment: these results are simulated and no email was delivered.</AlertDescription>
          </Alert>
        )}
        {inProgress && (
          <Card>
            <CardContent className="space-y-2 py-4">
              <div className="flex justify-between text-sm">
                <span className="font-medium">{c.status === "queued" ? "Queued — starting shortly" : "Sending…"}</span>
                <span className="tabular-nums text-muted-foreground">
                  {formatNumber(processed)} of {formatNumber(s.eligible)}
                </span>
              </div>
              <Progress value={progress} aria-label="Send progress" />
              <p className="text-xs text-muted-foreground">
                Sending starts when you approve. Large lists may need another pass—use Continue sending or wait for the daily worker if
                progress stalls.
              </p>
              <Button variant="outline" size="sm" onClick={resumeSending} disabled={resuming}>
                {resuming ? <Loader2 className="animate-spin" /> : null}
                Continue sending
              </Button>
            </CardContent>
          </Card>
        )}
        {c.status === "partially_failed" && (
          <Alert variant="destructive">
            <AlertTitle>Some messages could not be sent</AlertTitle>
            <AlertDescription>Filter recipients by “Failed” or “Needs review” below to see who did not receive the update.</AlertDescription>
          </Alert>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Rate
            label="Delivered"
            rate={r.deliveryRate}
            num={s.delivered}
            den={s.accepted}
            denLabel="accepted"
            def={RATE_DEFINITIONS.deliveryRate}
            active={filtersEqual(filter, { type: "status", status: "delivered" })}
            onClick={() => applyFilter({ type: "status", status: "delivered" })}
          />
          <Rate
            label="Opened (estimate)"
            rate={r.openRate}
            num={s.opened}
            den={s.delivered}
            denLabel="delivered"
            def={RATE_DEFINITIONS.openRate}
            active={filtersEqual(filter, { type: "engagement", engagement: "opened" })}
            onClick={() => applyFilter({ type: "engagement", engagement: "opened" })}
          />
          <Rate
            label="Clicked"
            rate={r.clickRate}
            num={s.clicked}
            den={s.delivered}
            denLabel="delivered"
            def={RATE_DEFINITIONS.clickRate}
            active={filtersEqual(filter, { type: "engagement", engagement: "clicked" })}
            onClick={() => applyFilter({ type: "engagement", engagement: "clicked" })}
          />
          <Rate
            label="Bounced"
            rate={r.bounceRate}
            num={s.bounced}
            den={s.accepted}
            denLabel="accepted"
            def={RATE_DEFINITIONS.bounceRate}
            active={filtersEqual(filter, { type: "status", status: "bounced" })}
            onClick={() => applyFilter({ type: "status", status: "bounced" })}
          />
        </div>

        <div className="grid gap-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
          <Count label="Selected" value={s.selected} />
          <Count label="Excluded" value={s.excluded} />
          <Count
            label="Accepted"
            value={s.accepted}
            active={filtersEqual(filter, { type: "status", status: "accepted" })}
            onClick={() => applyFilter({ type: "status", status: "accepted" })}
          />
          <Count
            label="Failed"
            value={s.failed}
            active={filtersEqual(filter, { type: "status", status: "failed" })}
            onClick={() => applyFilter({ type: "status", status: "failed" })}
          />
          <Count
            label="Spam complaints"
            value={s.complained}
            active={filtersEqual(filter, { type: "status", status: "complained" })}
            onClick={() => applyFilter({ type: "status", status: "complained" })}
          />
          <Count label="Unsubscribed" value={s.unsubscribed} />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Delivery breakdown</CardTitle>
            <p className="text-xs text-muted-foreground">Click a segment or row to list those recipients below.</p>
          </CardHeader>
          <CardContent className="space-y-5">
            <div
              className="flex h-3 overflow-hidden rounded-full bg-muted"
              role="img"
              aria-label={`Delivery mix: ${composition.map((seg) => `${seg.label} ${formatNumber(seg.value)}`).join(", ")}`}
            >
              {composition.map((seg) =>
                seg.value > 0 ? (
                  <button
                    key={seg.id}
                    type="button"
                    title={`${seg.label}: ${formatNumber(seg.value)}`}
                    aria-pressed={filtersEqual(filter, seg.filter)}
                    className={cn(
                      "h-full min-w-0 transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      SEGMENT_TONE[seg.id],
                      filtersEqual(filter, seg.filter) && "ring-2 ring-ring ring-offset-1",
                    )}
                    style={{ width: `${Math.max(seg.share * 100, seg.value > 0 ? 1.5 : 0)}%` }}
                    onClick={() => applyFilter(seg.filter)}
                  />
                ) : null,
              )}
            </div>
            <ul className="flex flex-wrap gap-3 text-xs text-muted-foreground">
              {composition.map((seg) => (
                <li key={seg.id} className="inline-flex items-center gap-1.5">
                  <span className={cn("size-2 rounded-full", SEGMENT_TONE[seg.id])} aria-hidden />
                  {seg.label}
                </li>
              ))}
            </ul>
            <div className="space-y-3" aria-label="Recipients by outcome and engagement">
              {rows.map((row, i) => {
                const active = filtersEqual(filter, row.filter);
                return (
                  <button
                    key={row.label}
                    type="button"
                    className={cn(
                      "grid w-full grid-cols-[88px_1fr_72px] items-center gap-3 rounded-lg px-1 py-0.5 text-left text-sm transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active && "bg-muted/80 ring-1 ring-ring/40",
                    )}
                    aria-pressed={active}
                    onClick={() => applyFilter(row.filter)}
                  >
                    <span className="text-muted-foreground">{row.label}</span>
                    <div className="h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                      <div
                        className="h-full rounded-full bg-brand"
                        style={{
                          width: `${Math.max(row.value > 0 ? 2 : 0, row.share * 100)}%`,
                          opacity: 1 - i * 0.12,
                        }}
                      />
                    </div>
                    <span className="text-right tabular-nums">
                      {formatNumber(row.value)}
                      <span className="ml-1.5 text-xs text-muted-foreground">{formatRate(row.share)}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <div ref={recipientsRef}>
          <Recipients
            key={selectValue(filter)}
            campaignId={c.id}
            stats={s}
            filter={filter}
            q={recipientQ}
            debouncedQ={debouncedRecipientQ}
            onQChange={setRecipientQ}
            onFilterChange={(next) => applyFilter(next, false)}
            refreshKey={processed + s.delivered + s.opened}
          />
        </div>

        {detail.excluded.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Excluded at send time ({formatNumber(detail.excluded.length)})</CardTitle>
            </CardHeader>
            <CardContent className="px-0">
              <ul className="divide-y text-sm">
                {detail.excluded.map((e) => (
                  <li key={e.investorId} className="flex justify-between gap-4 px-6 py-2">
                    <span className="truncate">{e.name || e.email}</span>
                    <span className="text-muted-foreground">{e.reason.replace(/_/g, " ")}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        <TrackingNote />
      </PageBody>
      <EmailDialog open={emailOpen} onOpenChange={setEmailOpen} campaignId={c.id} subject={c.subject} />
    </>
  );
}

function Rate({
  label,
  rate,
  num,
  den,
  denLabel,
  def,
  active,
  onClick,
}: {
  label: string;
  rate: number | null;
  num: number;
  den: number;
  denLabel: string;
  def: string;
  active?: boolean;
  onClick?: () => void;
}) {
  const body = (
    <>
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="mt-2 text-2xl font-semibold tabular-nums tracking-tight">{formatRate(rate)}</div>
      <div className="mt-1 text-xs text-muted-foreground tabular-nums">
        {formatNumber(num)} of {formatNumber(den)} {denLabel}
      </div>
    </>
  );
  if (!onClick) {
    return (
      <div className="rounded-xl border bg-card p-4" title={def}>
        {body}
      </div>
    );
  }
  return (
    <button
      type="button"
      title={def}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-xl border bg-card p-4 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active && "ring-2 ring-ring",
      )}
    >
      {body}
    </button>
  );
}

function Count({
  label,
  value,
  active,
  onClick,
}: {
  label: string;
  value: number;
  active?: boolean;
  onClick?: () => void;
}) {
  const body = (
    <>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="font-semibold tabular-nums">{formatNumber(value)}</div>
    </>
  );
  if (!onClick) {
    return <div className="rounded-lg border px-3 py-2">{body}</div>;
  }
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-lg border px-3 py-2 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active && "ring-2 ring-ring",
      )}
    >
      {body}
    </button>
  );
}

function Recipients({
  campaignId,
  stats,
  filter,
  q,
  debouncedQ,
  onQChange,
  onFilterChange,
  refreshKey,
}: {
  campaignId: string;
  stats: Campaign["stats"];
  filter: RecipientListFilter;
  q: string;
  debouncedQ: string;
  onQChange: (q: string) => void;
  onFilterChange: (f: RecipientListFilter) => void;
  refreshKey: number;
}) {
  const filterKey = `${selectValue(filter)}:${debouncedQ}`;
  const [pager, setPager] = useState<{ key: string; cursors: (string | null)[] }>({ key: filterKey, cursors: [null] });
  const cursors = useMemo(
    () => (pager.key === filterKey ? pager.cursors : [null]),
    [pager.key, pager.cursors, filterKey],
  );
  const setCursors = (fn: (c: (string | null)[]) => (string | null)[]) =>
    setPager({ key: filterKey, cursors: fn(cursors) });
  const [page, setPage] = useState<Page<CampaignRecipient> | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    const p = recipientListSearchParams(filter, debouncedQ);
    const cursor = cursors[cursors.length - 1];
    if (cursor) p.set("cursor", cursor);
    let cancelled = false;
    api<Page<CampaignRecipient>>(`/api/campaigns/${campaignId}/recipients?${p}`)
      .then((res) => !cancelled && setPage(res))
      .catch((err) => !cancelled && toast.error(errorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [campaignId, filter, debouncedQ, cursors, refreshKey]);

  const count = filterCount(filter, stats);
  const exportParams = recipientListSearchParams(filter, debouncedQ);
  const searchActive = Boolean(debouncedQ);
  const exportHref = `/api/campaigns/${campaignId}/recipients/export${exportParams.toString() ? `?${exportParams}` : ""}`;
  const exportLabel =
    filter.type === "all"
      ? "Export all recipients"
      : count !== null
        ? `Export ${filterLabel(filter).toLowerCase()} (${formatNumber(count)})`
        : `Export ${filterLabel(filter).toLowerCase()}`;

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <CardTitle className="text-base">Recipients</CardTitle>
          {filter.type !== "all" && (
            <Badge variant="secondary" className="gap-1 font-normal">
              Showing: {filterLabel(filter)}
              {count !== null ? ` (${formatNumber(count)})` : ""}
              <button
                type="button"
                className="ml-0.5 rounded-sm p-0.5 hover:bg-muted"
                aria-label="Clear filter"
                onClick={() => onFilterChange({ type: "all" })}
              >
                <X className="size-3" />
              </button>
            </Badge>
          )}
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative min-w-0 flex-1 sm:min-w-48 sm:flex-initial sm:basis-56">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => onQChange(e.target.value)}
              placeholder="Search name, email, or organization"
              className="h-8 pl-8"
              aria-label="Search recipients"
            />
          </div>
          <Button asChild variant="outline" size="sm">
            <a href={exportHref} download>
              <Download /> {exportLabel}
            </a>
          </Button>
          <Select value={selectValue(filter)} onValueChange={(v) => onFilterChange(parseSelectValue(v))}>
            <SelectTrigger size="sm" className="w-44" aria-label="Filter recipients by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All recipients</SelectItem>
              <SelectItem value="engagement:opened">Opened</SelectItem>
              <SelectItem value="engagement:clicked">Clicked</SelectItem>
              {RECIPIENT_STATUSES.map((st) => (
                <SelectItem key={st} value={st}>
                  {st.replace(/_/g, " ").replace(/^\w/, (m) => m.toUpperCase())}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent className="px-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-8" />
              <TableHead>Recipient</TableHead>
              <TableHead className="hidden md:table-cell">Organization</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="hidden sm:table-cell">Engagement</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {page === null ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center">
                  <Loader2 className="mx-auto size-4 animate-spin text-muted-foreground" />
                </TableCell>
              </TableRow>
            ) : page.items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                  {searchActive ? "No recipients match your search." : "No recipients with this status."}
                </TableCell>
              </TableRow>
            ) : (
              page.items.flatMap((rc) => {
                const open = expanded === rc.id;
                const rows = [
                  <TableRow key={rc.id} className="cursor-pointer" onClick={() => setExpanded(open ? null : rc.id)} aria-expanded={open}>
                    <TableCell>
                      <ChevronRight className={cn("size-4 transition-transform duration-150 ease-(--ease-out)", open && "rotate-90")} />
                    </TableCell>
                    <TableCell>
                      <div className="max-w-60 truncate font-medium">{fullName(rc) || rc.email}</div>
                      <div className="max-w-60 truncate text-xs text-muted-foreground">{rc.email}</div>
                    </TableCell>
                    <TableCell className="hidden max-w-48 truncate md:table-cell">{rc.organization || "—"}</TableCell>
                    <TableCell>
                      <StatusBadge status={rc.status} />
                    </TableCell>
                    <TableCell className="hidden text-xs text-muted-foreground sm:table-cell">
                      {[rc.openedAt && "Opened", rc.clickedAt && "Clicked", rc.unsubscribedAt && "Unsubscribed"].filter(Boolean).join(" · ") || "—"}
                    </TableCell>
                  </TableRow>,
                ];
                if (open) {
                  rows.push(
                    <TableRow key={`${rc.id}-events`} className="hover:bg-transparent">
                      <TableCell />
                      <TableCell colSpan={4} className="reveal">
                        <Timeline campaignId={campaignId} recipient={rc} />
                      </TableCell>
                    </TableRow>,
                  );
                }
                return rows;
              })
            )}
          </TableBody>
        </Table>
        <div className="flex justify-end gap-2 px-6 pt-4">
          <Button variant="outline" size="sm" disabled={cursors.length <= 1} onClick={() => setCursors((c) => c.slice(0, -1))}>
            <ChevronLeft /> Previous
          </Button>
          <Button variant="outline" size="sm" disabled={!page?.nextCursor} onClick={() => page?.nextCursor && setCursors((c) => [...c, page.nextCursor])}>
            Next <ChevronRight />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function Timeline({ campaignId, recipient }: { campaignId: string; recipient: CampaignRecipient }) {
  const [events, setEvents] = useState<EmailEvent[] | null>(null);
  useEffect(() => {
    api<EmailEvent[]>(`/api/campaigns/${campaignId}/events?recipientId=${encodeURIComponent(recipient.id)}`)
      .then(setEvents)
      .catch(() => setEvents([]));
  }, [campaignId, recipient.id]);

  return (
    <div className="space-y-2 py-1 text-sm">
      <div className="text-xs text-muted-foreground">
        Queued {formatDateTime(recipient.queuedAt)} · {recipient.attempts} send attempt{recipient.attempts === 1 ? "" : "s"}
        {recipient.lastError && <span className="text-destructive"> · {recipient.lastError}</span>}
      </div>
      {events === null ? (
        <Loader2 className="size-4 animate-spin text-muted-foreground" />
      ) : events.length === 0 ? (
        <p className="text-xs text-muted-foreground">No provider events recorded yet.</p>
      ) : (
        <ol className="space-y-1">
          {events.map((e) => (
            <li key={e.id} className="flex gap-3 text-xs">
              <span className="w-40 shrink-0 tabular-nums text-muted-foreground">{formatDateTime(e.occurredAt)}</span>
              <span>
                {EVENT_LABEL[e.type] ?? e.type}
                {e.detail && <span className="text-muted-foreground"> — {e.detail}</span>}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function EmailDialog({ open, onOpenChange, campaignId, subject }: { open: boolean; onOpenChange: (o: boolean) => void; campaignId: string; subject: string }) {
  const [html, setHtml] = useState<string | null>(null);
  useEffect(() => {
    if (!open || html) return;
    api<{ html: string }>(`/api/campaigns/${campaignId}/html`)
      .then((r) => setHtml(r.html))
      .catch((err) => toast.error(errorMessage(err)));
  }, [open, html, campaignId]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[90svh] max-w-[min(820px,96vw)] flex-col gap-0 p-0 sm:max-w-[min(820px,96vw)]">
        <DialogHeader className="border-b px-5 py-3">
          <DialogTitle className="truncate pr-8">{subject}</DialogTitle>
        </DialogHeader>
        <div className="min-h-0 flex-1 bg-muted/40 p-4">
          {html ? (
            <iframe title="Sent email" srcDoc={html} sandbox="allow-popups allow-popups-to-escape-sandbox" className="h-full w-full rounded-md border bg-white" />
          ) : (
            <Loader2 className="mx-auto mt-20 size-5 animate-spin text-muted-foreground" />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
