import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import { useComposer } from "@/components/chat/composer/composer-context";

const LOOK = {
  ready: "bg-brand text-primary-foreground",
  saving: "bg-brand/60 text-primary-foreground",
  empty: "bg-disabled text-disabled-foreground",
} as const;

const lookOf = (saving: boolean, ready: boolean): keyof typeof LOOK => {
  if (saving) {
    return "saving";
  }
  return ready ? "ready" : "empty";
};

export function ComposerSave() {
  const { actions, state } = useComposer();
  const look = lookOf(state.saving, state.ready);
  return (
    <button
      aria-keyshortcuts="Enter"
      className={cn(
        `flex h-6.5 items-center rounded-control px-2.5 font-medium text-xs outline-none transition-colors duration-150 ${FOCUS_RING} disabled:cursor-default`,
        LOOK[look]
      )}
      disabled={look !== "ready"}
      onClick={actions.submit}
      onMouseDown={(event) => event.preventDefault()}
      type="button"
    >
      {state.saving ? "Saving…" : "Save"}
    </button>
  );
}
