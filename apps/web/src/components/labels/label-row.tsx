import type { SmartLabel } from "@avazal/schema/mail-ai";
import { Button } from "@avazal/ui/components/button";
import { LabelMarker } from "@/components/labels/label-marker";

export function LabelRow({
  label,
  onEdit,
}: {
  readonly label: SmartLabel;
  readonly onEdit: () => void;
}) {
  return (
    <div className="flex h-14 items-center gap-2.5 pr-2 pl-4">
      <LabelMarker color={label.color} />
      <div className="flex min-w-0 max-w-120 flex-1 flex-col">
        <span className="truncate font-medium text-ink text-label leading-5">
          {label.name}
        </span>
        <span className="truncate text-ink-faint text-xs leading-4">
          {label.description}
        </span>
      </div>
      <Button
        aria-label={`Edit ${label.name}`}
        className="ml-auto px-2"
        onClick={onEdit}
        size="mail"
        variant="quiet"
      >
        Edit
      </Button>
    </div>
  );
}
