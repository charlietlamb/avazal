import { useCopy } from "@avazal/ui/hooks/use-copy";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import { CopyIcon, SmallCheckIcon } from "@/components/chat/chat-icons";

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

export function CodeCopyBar({
  code,
  language,
}: {
  readonly code: string;
  readonly language: string | null;
}) {
  if (language === null) {
    return <CopyChip className="absolute top-2 right-2" code={code} />;
  }
  return (
    <div className="flex h-4 items-center">
      <span className="min-w-0 flex-1 truncate font-mono text-2xs text-ink-subtle">
        {language}
      </span>
      <CopyChip code={code} />
    </div>
  );
}
