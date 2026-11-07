import type { LabelColor } from "@avazal/schema/mail/ai";
import { LabelMarkerSlot } from "@/components/labels/label-marker-slot";
import { LabelDot } from "@/components/mail/labels/label-dot";

export function LabelMarker({ color }: { readonly color: LabelColor }) {
  return (
    <LabelMarkerSlot>
      <LabelDot className="rounded-2xs" color={color} />
    </LabelMarkerSlot>
  );
}
