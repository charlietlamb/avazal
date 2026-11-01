import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { CodeCopyBar } from "@/components/chat/code-copy";
import { CodeText } from "@/components/chat/code-text";

export function CodeBlock({
  children,
  code,
  language,
}: {
  readonly children?: ReactNode;
  readonly code: string;
  readonly language: string | null;
}) {
  return (
    <div
      className={cn(
        "group/code relative flex w-160 max-w-full flex-col gap-1.5 rounded-control bg-raised px-3 ring-1 ring-border ring-inset",
        language === null ? "py-2.5" : "pt-2 pb-2.5"
      )}
      data-code-block=""
    >
      <CodeCopyBar code={code} language={language} />
      <CodeText code={code} language={language}>
        {children}
      </CodeText>
    </div>
  );
}
