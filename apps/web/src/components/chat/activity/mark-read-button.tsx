import { iconButtonVariants } from "@avazal/ui/lib/styles/buttons/icon-button-variants";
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
      <button
        aria-label={label}
        className={iconButtonVariants({ size: "lg", variant: "toolbar" })}
        onClick={onClick}
        type="button"
      >
        <Glyph aria-hidden="true" />
      </button>
    </MessageBarTooltip>
  );
}
