import { CodeBlockBar } from "@avazal/ui/components/code/code-block-bar";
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
        "code-block relative flex max-w-full flex-col gap-1.5",
        className
      )}
      data-code-block=""
    >
      <CodeBlockBar code={code} language={language} />
      <CodeText className="pr-6" code={code} language={language}>
        {children}
      </CodeText>
    </div>
  );
}
