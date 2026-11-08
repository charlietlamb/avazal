import type { SmartLabel } from "@avazal/schema/mail/ai";
import { LabelDot } from "@/components/mail/labels/label-dot";

export function LabelMenuFace({ label }: { readonly label: SmartLabel }) {
  return (
    <>
      <span className="flex size-4 items-center justify-center">
        <LabelDot color={label.color} />
      </span>
      <span className="flex-1 truncate">{label.name}</span>
    </>
  );
}
