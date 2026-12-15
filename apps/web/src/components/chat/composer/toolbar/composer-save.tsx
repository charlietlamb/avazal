import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { keepFocus } from "@/components/chat/composer/agent/keep-focus";
import { useComposer } from "@/components/chat/composer/frame/composer-context";

const LOOK = {
  ready: "bg-brand text-primary-foreground",
  empty: "bg-disabled text-disabled-foreground",
} as const;

export function ComposerSave() {
  const { actions, state } = useComposer();
  const look = state.ready ? "ready" : "empty";
  return (
    <button
      aria-keyshortcuts="Enter"
      className={cn(
        `flex h-6.5 items-center rounded-control px-2.5 font-medium text-xs outline-none transition-colors ${FOCUS_RING} disabled:cursor-default`,
        LOOK[look]
      )}
      disabled={look !== "ready"}
      onClick={actions.submit}
      onMouseDown={keepFocus}
      type="button"
    >
      Save
    </button>
  );
}
