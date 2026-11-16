import { Badge } from "@avazal/ui/components/badge/badge";
import type { StatusTone } from "@avazal/ui/lib/styles/buttons/badge-styles";

export function ConnectStateBadge({
  label,
  tone,
}: {
  readonly label: string;
  readonly tone: StatusTone;
}) {
  return (
    <Badge variant="status">
      <Badge.Dot tone={tone} />
      {label}
    </Badge>
  );
}
