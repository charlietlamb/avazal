import { Button } from "@avazal/ui/components/button";
import { DialogTitle } from "@avazal/ui/components/ui/dialog";
import type { PlaceholderReason } from "@/labels/label-editor-mode";
import { LIMIT_MESSAGE } from "@/labels/label-save-error";

const COPY: Record<PlaceholderReason, { title: string; body: string }> = {
  empty: { title: "No labels", body: "Create a label to start." },
  idle: { title: "Labels", body: "Choose a label to edit it." },
  limit: { title: "Label limit reached", body: LIMIT_MESSAGE },
  missing: { title: "Label not found", body: "This label no longer exists." },
};

export function LabelEditorPlaceholder({
  onClose,
  reason,
}: {
  readonly onClose: () => void;
  readonly reason: PlaceholderReason;
}) {
  return (
    <div className="flex flex-col gap-4 p-5">
      <div className="flex flex-col gap-1">
        <DialogTitle className="font-medium text-[13px] text-ink leading-4">
          {COPY[reason].title}
        </DialogTitle>
        <p className="text-[13px] text-ink-muted leading-5">
          {COPY[reason].body}
        </p>
      </div>
      <Button className="self-end" onClick={onClose} size="mail" variant="line">
        Close
      </Button>
    </div>
  );
}
