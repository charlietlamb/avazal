import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { keepFocus } from "@/components/chat/composer/agent/keep-focus";
import { useComposer } from "@/components/chat/composer/frame/composer-context";

export function ComposerCancel() {
  const { actions } = useComposer();
  return (
    <button
      className={cn(
        "flex h-6.5 items-center rounded-control px-2.5 font-medium text-ink text-xs shadow-line outline-none transition-colors hover:bg-alpha-4",
        FOCUS_RING
      )}
      onClick={actions.cancel}
      onMouseDown={keepFocus}
      type="button"
    >
      Cancel
    </button>
  );
}
