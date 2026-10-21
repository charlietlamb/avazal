import { Button } from "@avazal/ui/components/button";
import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";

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
      <kbd
        aria-hidden
        className="font-medium font-sans text-[11px] text-brand-key-foreground leading-4 group-disabled/button:text-disabled-key"
      >
        {meta === "⌘" ? "⌘↵" : "Ctrl ↵"}
      </kbd>
    </Button>
  );
}
