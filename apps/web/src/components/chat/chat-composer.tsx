import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";
import { cn } from "@avazal/ui/lib/utils";
import { DotsIcon, EmojiIcon, MentionIcon } from "@/components/chat/chat-icons";
import { ChevronIcon, PlusIcon } from "@/components/mail/nav-icons";

const TOOL = "flex size-6 shrink-0 items-center justify-center text-ink-faint";

export function ChatComposer({
  className,
  placeholder,
}: {
  readonly className?: string;
  readonly placeholder: string;
}) {
  const mod = useMetaKeyLabel();
  return (
    <div className={cn("shrink-0", className)}>
      <div className="flex flex-col gap-1 rounded-lg bg-raised px-1.5 pt-2.5 pb-1.5 ring-1 ring-border ring-inset">
        <textarea
          aria-label={placeholder}
          className="field-sizing-content min-h-5 resize-none bg-transparent px-2 text-ink-body text-label outline-none placeholder:text-ink-subtle"
          disabled
          placeholder={placeholder}
          rows={1}
        />
        <div className="flex h-7 shrink-0 items-center gap-0.5 pl-2">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-chip text-ink-muted [&_svg]:size-3">
            <PlusIcon />
          </span>
          <span className={cn(TOOL, "font-medium text-xs underline")}>Aa</span>
          <span className={TOOL}>
            <EmojiIcon />
          </span>
          <span className={TOOL}>
            <MentionIcon />
          </span>
          <span className={cn(TOOL, "[&_svg]:size-3.25")}>
            <DotsIcon />
          </span>
          <span className="flex-1" />
          <span className="flex h-6 items-center rounded-sm bg-disabled">
            <span className="flex items-center gap-1.5 px-2">
              <span className="font-medium text-disabled-foreground text-xs">
                Send
              </span>
              <span className="font-medium text-2xs text-disabled-key">
                {mod}↵
              </span>
            </span>
            <span className="h-3 w-px bg-border" />
            <span className="flex h-6 w-5.5 items-center justify-center text-disabled-foreground [&_svg]:size-2.5">
              <ChevronIcon />
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
