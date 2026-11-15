import { CodeBlockHeader } from "@avazal/ui/components/code/code-block-header";
import { CodeText } from "@avazal/ui/components/code/code-text";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function CodeBlock({
  children,
  className,
  code,
  language,
}: {
  readonly children?: ReactNode;
  readonly className?: string;
  readonly code: string;
  readonly language: string | null;
}) {
  return (
    <div
      className={cn(
        "code-frame flex max-w-full flex-col overflow-hidden",
        className
      )}
      data-code-block=""
    >
      <CodeBlockHeader code={code} language={language} />
      <CodeText
        className="code-lines px-3 py-2.5"
        code={code}
        language={language}
      >
        {children}
      </CodeText>
    </div>
  );
}
