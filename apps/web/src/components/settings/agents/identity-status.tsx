import { Badge } from "@avazal/ui/components/badge/badge";
import type { StatusTone } from "@avazal/ui/lib/styles/buttons/badge-styles";

const statusOf = (
  enabled: boolean,
  keys: number
): { readonly label: string; readonly tone: StatusTone } => {
  if (!enabled) {
    return { label: "Paused", tone: "warning" };
  }
  if (keys === 0) {
    return { label: "No keys", tone: "neutral" };
  }
  return { label: keys === 1 ? "1 key" : `${keys} keys`, tone: "ok" };
};

export function IdentityStatus({
  enabled,
  keys,
}: {
  readonly enabled: boolean;
  readonly keys: number;
}) {
  const status = statusOf(enabled, keys);
  return (
    <Badge variant="status">
      <Badge.Dot tone={status.tone} />
      {status.label}
    </Badge>
  );
}
