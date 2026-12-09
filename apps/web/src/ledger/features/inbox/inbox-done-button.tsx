import { Kbd } from "@avazal/ui/components/kbd";
import { cn } from "@avazal/ui/lib/utils";
import { Button } from "@/ledger/components/controls/button";
import { RAISED_SURFACE } from "@/ledger/components/controls/raised-surface";
import { doneGlyph } from "@/ledger/components/icon/glyphs/inbox-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

export function InboxDoneButton({
  onDone,
  className,
}: {
  readonly onDone: (() => void) | undefined;
  readonly className?: string;
}) {
  return (
    <Button
      className={cn(
        RAISED_SURFACE,
        "gap-1.75 rounded-md pr-1.25 pl-2.25 tracking-[-0.005em]",
        className
      )}
      disabled={onDone === undefined}
      onClick={onDone}
      variant="ghost"
    >
      <Icon className="text-ink-secondary" glyph={doneGlyph} size={13} />
      <span className="text-ink">Done</span>
      <Kbd>E</Kbd>
    </Button>
  );
}
