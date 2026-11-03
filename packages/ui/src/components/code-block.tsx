import { CodeText } from "@avazal/ui/components/code-text";
import { CopyButton } from "@avazal/ui/components/copy-button";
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
      <CopyButton
        className="absolute top-1.5 right-1.5"
        label="Copy code"
        size="inline"
        value={code}
      />
      {language === null ? null : (
        <span
          className="truncate pr-6 text-2xs text-ink-subtle leading-4"
          data-code-header=""
        >
          {language}
        </span>
      )}
      <CodeText
        className={cn(language === null && "pr-6")}
        code={code}
        language={language}
      >
        {children}
      </CodeText>
    </div>
  );
}
