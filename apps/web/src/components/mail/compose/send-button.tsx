import { Button } from "@avazal/ui/components/buttons/button";
import { KbdChord } from "@avazal/ui/components/kbd";
import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";

export function SendButton({
  disabled,
  onSend,
  sending,
}: {
  readonly disabled: boolean;
  readonly onSend: () => void;
  readonly sending: boolean;
}) {
  const meta = useMetaKeyLabel();
  return (
    <Button
      aria-keyshortcuts={meta === "⌘" ? "Meta+Enter" : "Control+Enter"}
      className="gap-1.5"
      data-design="send"
      disabled={disabled || sending}
      onClick={onSend}
      size="mail"
      variant="brand"
    >
      {sending ? "Sending…" : "Send"}
      <KbdChord aria-hidden keys="mod+enter" variant="brand-label" />
    </Button>
  );
}
