import { iconButtonVariants } from "@avazal/ui/lib/icon-button-variants";
import { DotsIcon } from "@/components/chat/chat-icons";

export function HeaderMoreButton({
  className = iconButtonVariants({ size: "xs", variant: "faint" }),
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
