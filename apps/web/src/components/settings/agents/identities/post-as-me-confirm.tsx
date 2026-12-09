import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import type { ComponentProps } from "react";
import { SlackPreview } from "@/components/settings/agents/identities/slack-preview";

type Preview = Omit<ComponentProps<typeof SlackPreview>, "mode">;

export function PostAsMeConfirm({
  onClose,
  onConfirm,
  open,
  preview,
}: {
  readonly onClose: () => void;
  readonly onConfirm: () => void;
  readonly open: boolean;
  readonly preview: Preview;
}) {
  const name =
    preview.name.trim() === "" ? "this identity" : preview.name.trim();
  return (
    <DialogPanel
      description={`Messages go out under your Slack name and picture, marked as sent via ${name}.`}
      onClose={onClose}
      open={open}
      title={`Let ${name} post as you?`}
      width="picker"
    >
      <SlackPreview {...preview} mode="owner" />
      <DialogFooter
        label="Post as me"
        onCancel={onClose}
        onConfirm={() => {
          onConfirm();
          onClose();
        }}
      />
    </DialogPanel>
  );
}
