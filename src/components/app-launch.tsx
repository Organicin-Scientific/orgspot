"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight, FileText, Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  markSessionLaunchQuoteSeen,
  markTutorialDone,
  sessionOpeningQuote,
  shouldShowSessionLaunchQuote,
  splitQuoteAttribution,
  tutorialDone,
} from "@/lib/app-onboarding";

const TUTORIAL_STEPS = [
  {
    title: "Quarterly investor updates",
    icon: FileText,
    body: "Draft updates in Organicin's standard template: opening quote, TL;DR, Commercial, R&D, and Lowlights. The metrics strip stays comparable quarter to quarter.",
  },
  {
    title: "Start from New Update",
    icon: FileText,
    body: "Use New Update in the sidebar anytime. Each draft opens the living template with writing prompts so nothing half-finished reaches investors.",
  },
  {
    title: "Draft with the assistant",
    icon: Sparkles,
    body: "Paste notes or attach a document in the Assistant tab. It fills prompts and edits blocks inside the template without changing the section order.",
  },
  {
    title: "Preview, test, then send",
    icon: Send,
    body: "Preview email, PDF, and mobile layouts. Run test sends when settings are ready, then Confirm and send when the draft is final.",
  },
] as const;

const launchStoreSubscribe = () => () => {};

function readSessionQuote(): string | null {
  if (!shouldShowSessionLaunchQuote()) return null;
  return sessionOpeningQuote();
}

/**
 * Opening quote on each new browser session; a short product tour only the first time someone
 * uses the app on this device.
 */
export function AppLaunchExperience() {
  const sessionQuote = useSyncExternalStore(launchStoreSubscribe, readSessionQuote, () => null);
  const [quoteDismissed, setQuoteDismissed] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [step, setStep] = useState(0);

  const quoteOpen = sessionQuote !== null && !quoteDismissed;
  const quoteText = sessionQuote ?? "";

  const closeQuote = useCallback(() => {
    markSessionLaunchQuoteSeen();
    setQuoteDismissed(true);
    if (!tutorialDone()) {
      setStep(0);
      setTutorialOpen(true);
    }
  }, []);

  const finishTutorial = useCallback(() => {
    markTutorialDone();
    setTutorialOpen(false);
  }, []);

  const { quote, attribution } = splitQuoteAttribution(quoteText);
  const current = TUTORIAL_STEPS[step]!;
  const Icon = current.icon;

  return (
    <>
      <Dialog open={quoteOpen} onOpenChange={(open) => !open && closeQuote()}>
        <DialogContent className="sm:max-w-lg" showCloseButton>
          <DialogHeader className="sr-only">
            <DialogTitle>Opening quote</DialogTitle>
            <DialogDescription>A line from past investor updates.</DialogDescription>
          </DialogHeader>
          <blockquote className="space-y-3 px-1 pt-2 text-center">
            <p className="text-[19px] italic leading-relaxed text-[#4b5563]">&ldquo;{quote}&rdquo;</p>
            {attribution && <footer className="text-sm text-muted-foreground">— {attribution}</footer>}
          </blockquote>
          <DialogFooter className="border-0 bg-transparent pt-2">
            <Button variant="brand" className="w-full sm:w-auto" onClick={closeQuote}>
              Continue
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={tutorialOpen}
        onOpenChange={(open) => {
          if (!open) finishTutorial();
        }}
      >
        <DialogContent className="sm:max-w-md" showCloseButton>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Icon className="size-4 text-[var(--doc-brand,#1f6f5c)]" aria-hidden />
              {current.title}
            </DialogTitle>
            <DialogDescription className="text-left leading-relaxed">{current.body}</DialogDescription>
          </DialogHeader>
          <p className="text-center text-xs tabular-nums text-muted-foreground">
            {step + 1} of {TUTORIAL_STEPS.length}
          </p>
          <DialogFooter className="flex-row justify-between gap-2 sm:justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              <ChevronLeft />
              Back
            </Button>
            {step < TUTORIAL_STEPS.length - 1 ? (
              <Button type="button" variant="brand" size="sm" onClick={() => setStep((s) => s + 1)}>
                Next
                <ChevronRight />
              </Button>
            ) : (
              <Button type="button" variant="brand" size="sm" onClick={finishTutorial}>
                Got it
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}