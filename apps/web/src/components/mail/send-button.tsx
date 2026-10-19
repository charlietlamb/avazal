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
      className="pr-2 pl-3"
      disabled={disabled || sending}
      onClick={onSend}
      size="mail"
      variant="brand"
    >
      {sending ? "Sending…" : "Send"}
      <kbd
        aria-hidden
        className="font-normal font-sans text-[11px] text-brand-key-foreground leading-3 group-disabled/button:text-disabled-key"
      >
        {meta === "⌘" ? "⌘↵" : "Ctrl ↵"}
      </kbd>
    </Button>
  );
}
