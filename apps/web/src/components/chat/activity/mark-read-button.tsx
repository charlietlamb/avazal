import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import type { Icon } from "@phosphor-icons/react";
import { MessageBarTooltip } from "@/components/chat/message/hover-bar/message-bar-tooltip";

export function MarkReadButton({
  icon: Glyph,
  label,
  onClick,
  shortcut,
}: {
  readonly icon: Icon;
  readonly label: string;
  readonly onClick: () => void;
  readonly shortcut: string;
}) {
  return (
    <MessageBarTooltip label={label} shortcut={shortcut}>
      <IconButton
        aria-label={label}
        onClick={onClick}
        size="lg"
        type="button"
        variant="toolbar"
      >
        <Glyph aria-hidden="true" />
      </IconButton>
    </MessageBarTooltip>
  );
}
