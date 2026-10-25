import { useCopy } from "@avazal/ui/hooks/use-copy";
import { cn } from "@avazal/ui/lib/utils";
import { type ReactNode, useEffect, useState } from "react";
import {
  type CodeLines,
  type CodeTone,
  highlightLines,
  loadHighlights,
  plainLines,
} from "@/chat/code-highlight";

const TONE: Record<CodeTone, string> = {
  plain: "text-code-plain",
  keyword: "text-code-keyword",
  string: "text-code-string",
  function: "text-code-function",
  type: "text-code-type",
  number: "text-code-number",
  comment: "text-code-comment",
};

const CODE_TEXT =
  "whitespace-pre-wrap break-words font-mono text-code-plain text-xs leading-4.5";

const LINE_PX = 18;

function useHighlighted(code: string, language: string | null) {
  const [lines, setLines] = useState<CodeLines | null>(null);
  useEffect(() => {
    setLines(null);
    if (language === null) {
      return;
    }
    let live = true;
    loadHighlights().then(
      (highlights) => {
        if (live) {
          setLines(highlightLines(highlights, code, language));
        }
      },
      () => undefined
    );
    return () => {
      live = false;
    };
  }, [code, language]);
  return lines ?? plainLines(code);
}

function CopyCode({ code }: { readonly code: string }) {
  const { copied, copy } = useCopy();
  return (
    <button
      className="rounded-xs text-2xs text-ink-subtle outline-none hover:text-ink-secondary focus-visible:ring-2 focus-visible:ring-ring/30"
      onClick={() => copy(code)}
      type="button"
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function Highlighted({
  code,
  language,
}: {
  readonly code: string;
  readonly language: string | null;
}) {
  const lines = useHighlighted(code, language);
  return lines.map((line, index) => (
    <span key={`line:${index}`}>
      {line.map((run, at) => (
        <span className={TONE[run.tone]} key={`run:${at}`}>
          {run.text}
        </span>
      ))}
      {index < lines.length - 1 ? "\n" : null}
    </span>
  ));
}

export function CodeBlock({
  children,
  code,
  label,
  language,
  lines,
}: {
  readonly children?: ReactNode;
  readonly code: string;
  readonly label?: ReactNode;
  readonly language: string | null;
  readonly lines?: number;
}) {
  return (
    <div
      className="flex w-full max-w-140 flex-col gap-0.5 rounded-control bg-raised px-3 py-2 ring-1 ring-border ring-inset"
      data-code-block=""
    >
      <div className="flex h-4 items-center justify-between gap-3">
        <span className="min-w-0 truncate font-mono text-2xs text-ink-subtle">
          {label ?? language}
        </span>
        <CopyCode code={code} />
      </div>
      <pre
        className={cn(CODE_TEXT, lines !== undefined && "overflow-hidden")}
        style={lines === undefined ? undefined : { height: lines * LINE_PX }}
      >
        <code>
          {children ?? <Highlighted code={code} language={language} />}
        </code>
      </pre>
    </div>
  );
}
