import { MAX_SMART_LABELS, type SmartLabel } from "@avazal/schema/mail-ai";
import type { LabelEditTarget } from "@/labels/label-settings-state";

export type LabelEditorMode =
  | { readonly kind: "create" }
  | { readonly kind: "edit"; readonly label: SmartLabel }
  | { readonly kind: "idle" };

const IDLE: LabelEditorMode = { kind: "idle" };

export const labelEditorMode = (
  editing: LabelEditTarget | null,
  labels: readonly SmartLabel[]
): LabelEditorMode => {
  if (editing === null) {
    return IDLE;
  }
  if (editing === "new") {
    return labels.length >= MAX_SMART_LABELS ? IDLE : { kind: "create" };
  }
  const label = labels.find((candidate) => candidate.id === editing);
  return label ? { kind: "edit", label } : IDLE;
};
