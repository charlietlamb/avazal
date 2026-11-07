import { DotsIcon } from "@/components/chat/chat-icons";

export function HeaderMoreButton({
  className,
  label,
}: {
  readonly className: string;
  readonly label: string;
}) {
  return (
    <button aria-label={label} className={className} type="button">
      <DotsIcon />
    </button>
  );
}
