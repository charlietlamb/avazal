import { KbdChord } from "@avazal/ui/components/kbd";
import { cn } from "@avazal/ui/lib/utils";
import { useComposer } from "@/components/chat/composer/composer-context";

export function ComposerSave() {
  const { actions, state } = useComposer();
  return (
    <button
      aria-keyshortcuts="Enter"
      className={cn(
        "flex h-6.5 items-center gap-1.5 rounded-sm px-2.5 font-medium text-xs outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring/40",
        state.ready
          ? "bg-brand text-primary-foreground"
          : "bg-disabled text-disabled-foreground"
      )}
      disabled={!state.ready}
      onClick={actions.submit}
      onMouseDown={(event) => event.preventDefault()}
      type="button"
    >
      Save
      <KbdChord
        aria-hidden
        className={state.ready ? undefined : "text-disabled-key"}
        keys="enter"
        variant="brand-label"
      />
    </button>
  );
}
