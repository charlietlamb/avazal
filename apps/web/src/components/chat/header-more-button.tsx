import { DotsIcon } from "@/components/chat/chat-icons";
import { HEADER_ICON_BUTTON } from "@/components/chat/header-styles";

export function HeaderMoreButton({ label }: { readonly label: string }) {
  return (
    <button aria-label={label} className={HEADER_ICON_BUTTON} type="button">
      <DotsIcon />
    </button>
  );
}
