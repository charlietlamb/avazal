import { CodeBlockHeader } from "@avazal/ui/components/code/code-block-header";
import { CodeText } from "@avazal/ui/components/code/code-text";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

const PLAIN_LANGUAGES = new Set(["text", "txt", "plain", "plaintext"]);

const isCode = (language: string | null) =>
  language !== null && !PLAIN_LANGUAGES.has(language.toLowerCase());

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
        className={cn(
          "min-h-0 overflow-y-auto px-3 py-2.5",
          isCode(language) && "code-lines"
        )}
        code={code}
        language={language}
      >
        {children}
      </CodeText>
    </div>
  );
}
