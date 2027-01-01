"use client";

import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api-client";
import type { SuggestionRow } from "@/lib/content/opening-quotes";
import { PROMPT_OPEN } from "@/lib/content/template";

type QuotePayload = { used: string[]; suggestions: SuggestionRow[] };

export function OpeningQuoteMenu({
  editor,
  getPos,
  node,
}: {
  editor: Editor;
  getPos: () => number | undefined;
  node: ProseMirrorNode;
}) {
  const [rows, setRows] = useState<SuggestionRow[] | null>(null);
  const plain = node.textContent;
  const isPrompt = plain.includes(PROMPT_OPEN);

  useEffect(() => {
    if (!editor.isEditable) return;
    let cancelled = false;
    api<QuotePayload>("/api/updates/opening-quotes")
      .then((res) => !cancelled && setRows(res.suggestions))
      .catch(() => !cancelled && setRows([]));
    return () => {
      cancelled = true;
    };
  }, [editor.isEditable]);

  if (!editor.isEditable) return null;

  function apply(text: string) {
    const pos = getPos();
    if (typeof pos !== "number") return;
    const from = pos + 1;
    const to = pos + node.nodeSize - 1;
    editor
      .chain()
      .focus()
      .command(({ tr, state, dispatch }) => {
        if (to < from) return false;
        tr.replaceWith(from, to, state.schema.text(text));
        dispatch?.(tr);
        return true;
      })
      .run();
  }

  const fresh = rows?.filter((r) => !r.usedBefore) ?? [];
  const used = rows?.filter((r) => r.usedBefore) ?? [];

  return (
    <div
      contentEditable={false}
      className="pointer-events-none absolute -top-3 left-1/2 z-10 flex -translate-x-1/2 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100 has-data-[state=open]:pointer-events-auto has-data-[state=open]:opacity-100"
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex max-w-[min(20rem,calc(100vw-3rem))] items-center gap-1 rounded-md border bg-white px-2 py-0.5 font-sans text-[11px] font-medium text-[#444] shadow-sm [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[#eef1f0]"
          >
            {isPrompt ? "Pick opening quote" : "Opening quotes"}
            <ChevronDown className="size-3 opacity-60" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center" className="max-h-72 w-80 overflow-y-auto font-sans text-xs">
          {rows === null ? (
            <DropdownMenuItem disabled>Loading…</DropdownMenuItem>
          ) : (
            <>
              {fresh.length > 0 && (
                <>
                  <DropdownMenuLabel className="text-[10px] text-muted-foreground">Suggestions</DropdownMenuLabel>
                  {fresh.map((r) => (
                    <DropdownMenuItem key={r.text} className="whitespace-normal leading-snug" onSelect={() => apply(r.text)}>
                      {r.text}
                    </DropdownMenuItem>
                  ))}
                </>
              )}
              {used.length > 0 && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-[10px] text-muted-foreground">Used on a past update</DropdownMenuLabel>
                  {used.map((r) => (
                    <DropdownMenuItem
                      key={`used-${r.text}`}
                      className="whitespace-normal leading-snug text-muted-foreground"
                      onSelect={() => apply(r.text)}
                    >
                      {r.text}
                    </DropdownMenuItem>
                  ))}
                </>
              )}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}