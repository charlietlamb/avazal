import type { SmartLabel } from "@avazal/schema/mail/ai";
import { Button } from "@avazal/ui/components/buttons/button";
import { List } from "@avazal/ui/components/list/list";
import { LabelMarker } from "@/components/labels/label-marker";

export function LabelRow({
  label,
  onEdit,
}: {
  readonly label: SmartLabel;
  readonly onEdit: () => void;
}) {
  return (
    <List.Row className="h-14 flex-nowrap gap-2.5 py-0 pr-2 pl-4">
      <LabelMarker color={label.color} />
      <List.Content className="min-w-0 max-w-120">
        <List.Title className="font-medium text-ink">{label.name}</List.Title>
        <List.Description className="truncate">
          {label.description}
        </List.Description>
      </List.Content>
      <List.Actions className="ml-auto" reveal="always">
        <Button
          aria-label={`Edit ${label.name}`}
          className="px-2"
          onClick={onEdit}
          size="mail"
          variant="quiet"
        >
          Edit
        </Button>
      </List.Actions>
    </List.Row>
  );
}
