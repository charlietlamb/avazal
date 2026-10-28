import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { DocumentMode } from "@/documents/document-view";

const LABELS: Record<DocumentMode, string> = {
  read: "Read",
  edit: "Edit",
  markdown: "Markdown",
};

export function DocumentModeSwitch({
  mode,
  onMode,
  modes,
}: {
  readonly mode: DocumentMode;
  readonly onMode: (mode: DocumentMode) => void;
  readonly modes: readonly DocumentMode[];
}) {
  return (
    <fieldset
      aria-label="Document view"
      className="flex h-6 shrink-0 gap-0.5 rounded-[7px] bg-chip p-0.5"
    >
      {modes.map((item) => (
        <button
          aria-pressed={mode === item}
          className={cn(
            "rounded-[5px] px-2 font-medium text-ink-muted text-xs outline-none hover:text-ink",
            FOCUS_RING,
            mode === item && "bg-tab-active text-ink shadow-line"
          )}
          key={item}
          onClick={() => onMode(item)}
          type="button"
        >
          {LABELS[item]}
        </button>
      ))}
    </fieldset>
  );
}
