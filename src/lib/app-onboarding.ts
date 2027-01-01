import { OPENING_QUOTE_SUGGESTIONS } from "@/lib/content/opening-quotes";

export const SESSION_LAUNCH_QUOTE_KEY = "orgspot:launch-quote:v1";
export const TUTORIAL_DONE_KEY = "orgspot:tutorial:v1:done";

/** Playwright sets `NEXT_PUBLIC_SKIP_APP_LAUNCH=true` on the dev server so dialogs never block e2e. */
export function appLaunchExperienceEnabled(): boolean {
  return process.env.NEXT_PUBLIC_SKIP_APP_LAUNCH !== "true";
}

/** One suggestion per browser session, stable if already chosen this session. */
export function sessionOpeningQuote(): string {
  if (typeof window === "undefined") return OPENING_QUOTE_SUGGESTIONS[0];
  const stored = sessionStorage.getItem(SESSION_LAUNCH_QUOTE_KEY);
  if (stored) {
    try {
      const parsed = JSON.parse(stored) as { text?: string };
      if (parsed.text) return parsed.text;
    } catch {
      /* fall through */
    }
  }
  const text = OPENING_QUOTE_SUGGESTIONS[Math.floor(Math.random() * OPENING_QUOTE_SUGGESTIONS.length)]!;
  sessionStorage.setItem(SESSION_LAUNCH_QUOTE_KEY, JSON.stringify({ shown: false, text }));
  return text;
}

export function markSessionLaunchQuoteSeen(): void {
  try {
    const raw = sessionStorage.getItem(SESSION_LAUNCH_QUOTE_KEY);
    const base = raw ? (JSON.parse(raw) as { text?: string }) : {};
    sessionStorage.setItem(SESSION_LAUNCH_QUOTE_KEY, JSON.stringify({ ...base, shown: true }));
  } catch {
    sessionStorage.setItem(SESSION_LAUNCH_QUOTE_KEY, JSON.stringify({ shown: true }));
  }
}

export function shouldShowSessionLaunchQuote(): boolean {
  try {
    const raw = sessionStorage.getItem(SESSION_LAUNCH_QUOTE_KEY);
    if (!raw) return true;
    const parsed = JSON.parse(raw) as { shown?: boolean };
    return parsed.shown !== true;
  } catch {
    return true;
  }
}

export function tutorialDone(): boolean {
  try {
    return localStorage.getItem(TUTORIAL_DONE_KEY) === "1";
  } catch {
    return true;
  }
}

export function markTutorialDone(): void {
  try {
    localStorage.setItem(TUTORIAL_DONE_KEY, "1");
  } catch {
    /* private mode */
  }
}

export function splitQuoteAttribution(text: string): { quote: string; attribution: string | null } {
  const dash = text.lastIndexOf(" - ");
  if (dash === -1) return { quote: text, attribution: null };
  return { quote: text.slice(0, dash), attribution: text.slice(dash + 3) };
}