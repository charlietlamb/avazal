import { DotsIcon } from "@/components/chat/chat-icons";
import { HEADER_ICON_BUTTON } from "@/components/chat/header-styles";

export function HeaderMoreButton({
  className = HEADER_ICON_BUTTON,
  label,
}: {
  readonly className?: string;
  readonly label: string;
}) {
  return (
    <button aria-label={label} className={className} type="button">
      <DotsIcon />
    </button>
  );
}
