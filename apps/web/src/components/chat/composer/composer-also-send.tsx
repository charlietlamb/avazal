import { Checkbox } from "@avazal/ui/components/inputs/checkbox";
import { cn } from "@avazal/ui/lib/utils";
import { useId } from "react";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { useConversationComposer } from "@/components/chat/composer/variants/conversation-composer-context";

export function ComposerAlsoSend() {
  const { actions, state } = useComposer();
  const { meta } = useConversationComposer();
  const id = useId();
  return (
    <div
      className={cn(
        "flex h-5.5 w-fit shrink-0 select-none items-center gap-2 px-2 text-xs transition-colors",
        state.alsoSend ? "text-ink-secondary" : "text-ink-muted"
      )}
    >
      <Checkbox
        checked={state.alsoSend}
        id={id}
        onCheckedChange={actions.toggleAlsoSend}
        onMouseDown={(event) => event.preventDefault()}
      />
      <label className="cursor-pointer" htmlFor={id}>
        {meta.alsoSendLabel}
      </label>
    </div>
  );
}
