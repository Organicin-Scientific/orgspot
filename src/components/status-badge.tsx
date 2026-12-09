import { cn } from "@/lib/utils";

type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "brand";

const TONES: Record<Tone, string> = {
  neutral: "bg-muted/80 text-muted-foreground",
  info: "bg-sky-500/12 text-sky-700 dark:text-sky-300",
  success: "bg-success/12 text-success",
  warning: "bg-warning/15 text-amber-700 dark:text-warning",
  danger: "bg-destructive/12 text-destructive",
  brand: "bg-brand/12 text-brand",
};

const DOTS: Record<Tone, string> = {
  neutral: "bg-muted-foreground",
  info: "bg-sky-500",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
  brand: "bg-brand",
};

const LABELS: Record<string, [string, Tone]> = {
  // investors
  active: ["Active", "success"],
  unsubscribed: ["Unsubscribed", "neutral"],
  bounced: ["Bounced", "danger"],
  complained: ["Complained", "danger"],
  suppressed: ["Suppressed", "warning"],
  // updates
  draft: ["Draft", "neutral"],
  ready: ["Awaiting confirmation", "info"],
  sending: ["Sending", "brand"],
  sent: ["Sent", "success"],
  failed: ["Failed", "danger"],
  // campaigns
  pending_approval: ["Awaiting confirmation", "info"],
  queued: ["Queued", "neutral"],
  partially_failed: ["Partially failed", "warning"],
  cancelled: ["Cancelled", "neutral"],
  // recipients
  retry_wait: ["Retrying", "warning"],
  accepted: ["Accepted", "info"],
  delivered: ["Delivered", "success"],
  skipped: ["Skipped", "neutral"],
  needs_review: ["Needs review", "warning"],
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const [label, tone] = LABELS[status] ?? [status.replace(/_/g, " "), "neutral" as Tone];
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1.5 whitespace-nowrap rounded-md border border-transparent px-2 text-[11px] font-medium dark:border-white/5",
        TONES[tone],
        className,
      )}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", DOTS[tone])} aria-hidden />
      {label}
    </span>
  );
}
