"use client";

import { useSyncExternalStore } from "react";
import { greeting } from "@/lib/dashboard";

const subscribe = () => () => {};
/** Minute resolution keeps the snapshot stable between renders. */
const clientNow = () => Math.floor(Date.now() / 60_000);
const serverNow = () => null;

/** Rendered on the client so the greeting and date follow the viewer's clock, not the server's. */
export function DashboardGreeting({ name, meta }: { name: string; meta?: string }) {
  const minute = useSyncExternalStore(subscribe, clientNow, serverNow);
  const now = minute === null ? null : new Date(minute * 60_000);
  const date = now?.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  return (
    <div className="space-y-0.5">
      <div className="flex h-4 flex-wrap items-center gap-x-2 gap-y-0 text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
        {/* The page's h1 stays "Dashboard" so screen readers and tests can find the page by name. */}
        <h1>Dashboard</h1>
        {date && (
          <>
            <span aria-hidden>·</span>
            <span className="normal-case tracking-normal">{date}</span>
          </>
        )}
      </div>
      <p className="text-xl font-semibold tracking-tight sm:text-2xl">
        {now ? greeting(now.getHours()) : "Welcome back"}
        {name ? `, ${name}` : ""}
      </p>
      {meta && <p className="text-[13px] tabular-nums text-muted-foreground">{meta}</p>}
    </div>
  );
}
