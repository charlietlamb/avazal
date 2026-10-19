import type { PlaceholderReason } from "@/labels/label-editor-mode";
import { LIMIT_MESSAGE } from "@/labels/label-save-error";

const COPY: Record<PlaceholderReason, string> = {
  empty: "Your labels will show up here once you create one.",
  idle: "Choose a label to edit it, or create a new one.",
  limit: LIMIT_MESSAGE,
  missing: "This label no longer exists.",
};

export function LabelEditorPlaceholder({
  reason,
}: {
  readonly reason: PlaceholderReason;
}) {
  return (
    <div className="flex min-h-64 items-center justify-center rounded-xl border border-border border-dashed px-6 text-center">
      <p className="text-[13px] text-ink-faint leading-[18px]">
        {COPY[reason]}
      </p>
    </div>
  );
}
