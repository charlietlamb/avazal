import type { WhenKind } from "@avazal/schema/ambient/triggers/trigger";
import { CompactSwitch } from "@/components/triggers/editor/compact-switch";

const KIND_LABEL: Readonly<Record<WhenKind, string>> = {
  message: "A message arrives",
  schedule: "On a schedule",
};

const KINDS: readonly WhenKind[] = ["message", "schedule"];

export function WhenKindSwitch({
  kind,
  onChange,
}: {
  readonly kind: WhenKind;
  readonly onChange: (kind: WhenKind) => void;
}) {
  return (
    <CompactSwitch
      label="When"
      labels={KIND_LABEL}
      onChange={onChange}
      value={kind}
      values={KINDS}
    />
  );
}
