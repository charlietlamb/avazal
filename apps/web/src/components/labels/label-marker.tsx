import type { LabelColor } from "@avazal/schema/mail-ai";
import { LabelDot } from "@/components/mail/label-dot";

export function LabelMarker({ color }: { readonly color: LabelColor }) {
  return (
    <span className="flex h-5 w-3 shrink-0 items-center justify-center">
      <LabelDot className="rounded-2xs" color={color} />
    </span>
  );
}
