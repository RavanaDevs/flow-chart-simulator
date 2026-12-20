"use client";

import React, { useMemo, useRef } from "react";
import { lex, TokenKind } from "@/lib/sql/lexer";
import { Span } from "@/lib/sql/types";
import { cn } from "@/lib/utils";

const TOKEN_CLASS: Record<TokenKind, string> = {
  keyword: "text-sky-700 dark:text-sky-400 font-semibold",
  ident: "text-foreground",
  number: "text-amber-700 dark:text-amber-400",
  string: "text-emerald-700 dark:text-emerald-400",
  op: "text-fuchsia-700 dark:text-fuchsia-400",
  punct: "text-muted-foreground",
  comment: "text-muted-foreground italic",
  error: "text-destructive",
  eof: "",
};

type Segment = { text: string; kind: TokenKind | null; active: boolean; error: boolean };

function segments(src: string, activeSpan: Span | null, errorSpan: Span | null): Segment[] {
  const { tokens } = lex(src);
  const cuts = new Set<number>([0, src.length]);
  for (const t of tokens) {
    cuts.add(t.span.start);
    cuts.add(t.span.end);
  }
  for (const s of [activeSpan, errorSpan]) {
    if (s) {
      cuts.add(Math.min(s.start, src.length));
      cuts.add(Math.min(s.end, src.length));
    }
  }
  const points = [...cuts].sort((a, b) => a - b);
  const out: Segment[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]];
    if (a === b) continue;
    const tok = tokens.find((t) => t.span.start <= a && t.span.end >= b && t.kind !== "eof");
    out.push({
      text: src.slice(a, b),
      kind: tok?.kind ?? null,
      active: !!activeSpan && a >= activeSpan.start && b <= activeSpan.end,
      error: !!errorSpan && a >= errorSpan.start && b <= errorSpan.end,
    });
  }
  return out;
}

/**
 * A textarea over a highlighted mirror. The textarea's text is transparent;
 * the mirror underneath paints the colours, the running clause and the error
 * underline. Both share font, padding and wrapping so they line up exactly.
 */
export const SqlEditor: React.FC<{
  value: string;
  onChange: (v: string) => void;
  readOnly: boolean;
  activeSpan: Span | null;
  errorSpan: Span | null;
  placeholder: string;
  onRun: () => void;
}> = ({ value, onChange, readOnly, activeSpan, errorSpan, placeholder, onRun }) => {
  const mirror = useRef<HTMLPreElement>(null);
  const segs = useMemo(() => segments(value, activeSpan, errorSpan), [value, activeSpan, errorSpan]);
  // Zero-width error (end of query) still needs something to underline.
  const errorAtEnd = errorSpan && errorSpan.start >= value.length;

  const shared = "m-0 whitespace-pre-wrap break-words p-3 font-mono text-[15px] leading-6";

  return (
    <div className="relative h-full min-h-0 overflow-hidden rounded-lg border border-border bg-card focus-within:ring-2 focus-within:ring-ring/40">
      <pre ref={mirror} aria-hidden className={cn(shared, "pointer-events-none absolute inset-0 overflow-hidden")}>
        {segs.map((s, i) => (
          <span
            key={i}
            className={cn(
              s.kind ? TOKEN_CLASS[s.kind] : undefined,
              s.active && "bg-primary/15",
              s.error && "underline decoration-destructive decoration-wavy decoration-2 underline-offset-4"
            )}
          >
            {s.text}
          </span>
        ))}
        {errorAtEnd && (
          <span className="underline decoration-destructive decoration-wavy decoration-2 underline-offset-4">{"   "}</span>
        )}
        {"\n "}
      </pre>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onScroll={(e) => {
          if (mirror.current) mirror.current.scrollTop = e.currentTarget.scrollTop;
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            onRun();
          }
        }}
        readOnly={readOnly}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        placeholder={placeholder}
        aria-label={placeholder}
        className={cn(
          shared,
          "absolute inset-0 h-full w-full resize-none overflow-auto bg-transparent text-transparent caret-foreground outline-none selection:bg-primary/25 placeholder:text-muted-foreground",
          readOnly && "cursor-default"
        )}
      />
    </div>
  );
};
