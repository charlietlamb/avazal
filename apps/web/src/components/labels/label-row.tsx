import type { SmartLabel } from "@avazal/schema/mail-ai";
import { Button } from "@avazal/ui/components/button";
import { LabelDot } from "@/components/mail/label-dot";
import { SettingsRow } from "@/components/settings/settings-row";

export function LabelRow({
  label,
  onEdit,
}: {
  readonly label: SmartLabel;
  readonly onEdit: () => void;
}) {
  return (
    <SettingsRow
      action={
        <Button
          aria-label={`Edit ${label.name}`}
          onClick={onEdit}
          size="mail"
          variant="line"
        >
          Edit
        </Button>
      }
      description={<span className="line-clamp-2">{label.description}</span>}
      leading={
        <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-selected">
          <LabelDot className="size-2" color={label.color} />
        </span>
      }
      title={label.name}
    />
  );
}
