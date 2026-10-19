import { MAX_SMART_LABELS, type SmartLabel } from "@avazal/schema/mail-ai";
import type { LabelEditTarget } from "@/labels/label-settings-state";

export type PlaceholderReason = "empty" | "idle" | "limit" | "missing";

export type LabelEditorMode =
  | { readonly kind: "create" }
  | { readonly kind: "edit"; readonly label: SmartLabel }
  | { readonly kind: "placeholder"; readonly reason: PlaceholderReason };

const placeholder = (reason: PlaceholderReason): LabelEditorMode => ({
  kind: "placeholder",
  reason,
});

export const labelEditorMode = (
  editing: LabelEditTarget | null,
  labels: readonly SmartLabel[]
): LabelEditorMode => {
  if (editing === null) {
    return placeholder(labels.length === 0 ? "empty" : "idle");
  }
  if (editing === "new") {
    return labels.length >= MAX_SMART_LABELS
      ? placeholder("limit")
      : { kind: "create" };
  }
  const label = labels.find((candidate) => candidate.id === editing);
  return label ? { kind: "edit", label } : placeholder("missing");
};
