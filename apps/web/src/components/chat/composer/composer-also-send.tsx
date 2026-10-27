import { cn } from "@avazal/ui/lib/utils";
import { useComposer } from "@/components/chat/composer/composer-context";
import { TickIcon } from "@/components/chat/composer/composer-icons";
import { useConversationComposer } from "@/components/chat/composer/conversation-composer-context";

export function ComposerAlsoSend() {
  const { actions, state } = useComposer();
  const { meta } = useConversationComposer();
  const checked = state.alsoSend;
  return (
    <label className="flex w-fit cursor-pointer select-none items-center gap-2 pl-1 text-ink-muted text-xs">
      <input
        checked={checked}
        className="peer sr-only"
        onChange={actions.toggleAlsoSend}
        onMouseDown={(event) => event.preventDefault()}
        type="checkbox"
      />
      <span
        aria-hidden
        className={cn(
          "flex size-3.5 shrink-0 items-center justify-center rounded-tile ring-1 ring-inset transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ring/40",
          checked ? "bg-ink text-background ring-ink" : "ring-edge"
        )}
      >
        {checked ? <TickIcon height={10} strokeWidth="2.2" width={10} /> : null}
      </span>
      {meta.alsoSendLabel}
    </label>
  );
}
