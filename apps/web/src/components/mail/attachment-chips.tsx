import { AttachmentChip } from "@/components/mail/attachment-chip";
import type { AttachmentChip as Chip } from "@/mail/compose-attachments";

export function AttachmentChips({
  chips,
  onRemove,
}: {
  readonly chips: readonly Chip[];
  readonly onRemove: (chip: Chip) => void;
}) {
  if (chips.length === 0) {
    return null;
  }
  return (
    <ul aria-label="Attachments" className="flex flex-wrap gap-2 pb-6">
      {chips.map((chip) => (
        <AttachmentChip
          chip={chip}
          key={chip.id}
          onRemove={() => onRemove(chip)}
        />
      ))}
    </ul>
  );
}
