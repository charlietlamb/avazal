import { useCopy } from "@avazal/ui/hooks/use-copy";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { CopyIcon, SmallCheckIcon } from "@/components/chat/chat-icons";
import { CodeText } from "@/components/chat/code-text";

function CopyChip({
  className,
  code,
}: {
  readonly className?: string;
  readonly code: string;
}) {
  const { copied, copy } = useCopy();
  return (
    <button
      aria-label={copied ? "Copied" : "Copy code"}
      className={cn(
        `flex h-5 shrink-0 items-center gap-1 rounded-item px-1.5 font-medium text-2xs leading-3.5 outline-none focus-visible:opacity-100 ${FOCUS_RING} [&_svg]:size-3`,
        copied
          ? "bg-success/10 text-success"
          : "bg-chip text-ink-secondary opacity-0 group-focus-within/code:opacity-100 group-hover/code:opacity-100",
        className
      )}
      data-copy-code=""
      onClick={() => copy(code)}
      type="button"
    >
      {copied ? <SmallCheckIcon /> : <CopyIcon />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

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
      {language === null ? (
        <CopyChip className="absolute top-2 right-2" code={code} />
      ) : (
        <div className="flex h-4 items-center">
          <span className="min-w-0 flex-1 truncate font-mono text-2xs text-ink-subtle">
            {language}
          </span>
          <CopyChip code={code} />
        </div>
      )}
      <CodeText code={code} language={language}>
        {children}
      </CodeText>
    </div>
  );
}
