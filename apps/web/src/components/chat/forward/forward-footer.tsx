import { Button } from "@avazal/ui/components/button";
import { KbdChord } from "@avazal/ui/components/kbd";
import { useShortcut } from "@avazal/ui/hooks/use-shortcut";
import { useChatDirectory } from "@/components/chat/chat-context";
import { useForward } from "@/components/chat/composer/forward-context";
import { DIALOG_BUTTON } from "@/components/chat/delete-message-dialog";

export function ForwardFooter() {
  const { capabilities } = useChatDirectory();
  const { actions, state } = useForward();
  useShortcut("enter", { meta: true, onTrigger: actions.submit });
  const provider = capabilities?.linkOut?.label ?? null;
  return (
    <div className="flex items-center gap-2">
      <span className="flex-1 text-ink-subtle text-xs">
        {provider === null
          ? "Sends a link to the message."
          : `Sends a link. ${provider} shows the preview.`}
      </span>
      <Button
        className={DIALOG_BUTTON}
        onClick={actions.close}
        size="mail"
        type="button"
        variant="line"
      >
        Cancel
      </Button>
      <Button
        className={DIALOG_BUTTON}
        disabled={state.target === null || state.submitting}
        onClick={actions.submit}
        size="mail"
        type="button"
        variant="brand"
      >
        {state.submitting ? "Forwarding…" : "Forward"}
        <KbdChord aria-hidden keys="mod+enter" variant="brand-label" />
      </Button>
    </div>
  );
}
