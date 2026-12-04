import { RailFrame } from "@avazal/ui/components/rail-frame/rail-frame";
import { PlusIcon } from "@/components/icons/app-icons";

export function RailPlusButton({
  label,
  onClick,
}: {
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <RailFrame.Tooltip
      content={label}
      trigger={
        <RailFrame.AddButton aria-label={label} onClick={onClick}>
          <PlusIcon className="size-3.5" />
        </RailFrame.AddButton>
      }
    />
  );
}
