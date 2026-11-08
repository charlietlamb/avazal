import { HighlightedCode } from "@avazal/ui/components/code/highlighted-code";
import { cn } from "@avazal/ui/lib/utils";
import type { CSSProperties, ReactNode } from "react";

export const CODE_LINE_PX = 18;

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
    <pre className={cn("code-text", className)} style={style}>
      <code>
        {children ?? <HighlightedCode code={code} language={language} />}
      </code>
    </pre>
  );
}
