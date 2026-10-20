import { cn } from "@avazal/ui/lib/utils";
import { AttachmentChip } from "@/components/mail/attachment-chip";
import type { AttachmentChip as Chip } from "@/mail/compose-attachments";

export function AttachmentChips({
  chips,
  className,
  onRemove,
}: {
  readonly chips: readonly Chip[];
  readonly className?: string;
  readonly onRemove: (chip: Chip) => void;
}) {
  if (chips.length === 0) {
    return null;
  }
  return (
    <ul
      aria-label="Attachments"
      className={cn("flex flex-wrap gap-2", className)}
    >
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
