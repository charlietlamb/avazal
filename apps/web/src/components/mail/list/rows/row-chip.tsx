import { Badge } from "@avazal/ui/components/badge/badge";
import type { RowChip as Chip } from "@/mail/list/row-chip";

export function RowChip({ chip }: { readonly chip: Chip | null }) {
  if (chip === null) {
    return null;
  }
  return (
    <Badge data-design="row-chip" tone={chip.tone} variant="state">
      {chip.label}
    </Badge>
  );
}
