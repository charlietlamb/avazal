import { cn } from "@avazal/ui/lib/utils";
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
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

export const CODE_LINE_PX = 18;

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

export function CodeText({
  children,
  className,
  code,
  language,
  style,
}: {
  readonly children?: ReactNode;
  readonly className?: string;
  readonly code: string;
  readonly language: string | null;
  readonly style?: CSSProperties;
}) {
  return (
    <pre
      className={cn(
        "whitespace-pre-wrap break-words font-mono text-code-plain text-xs leading-4.5",
        className
      )}
      style={style}
    >
      <code>{children ?? <Highlighted code={code} language={language} />}</code>
    </pre>
  );
}
