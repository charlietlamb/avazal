import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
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
    <DialogFrame onClose={onClose} open={open} width="picker">
      <DialogFrame.Header>
        <DialogFrame.Heading>
          <DialogFrame.Title>Let {name} post as you?</DialogFrame.Title>
          <DialogFrame.Description>
            Messages go out under your Slack name and picture, marked as sent
            via {name}. You can switch back any time.
          </DialogFrame.Description>
        </DialogFrame.Heading>
      </DialogFrame.Header>
      <SlackPreview {...preview} mode="owner" />
      <DialogFooter
        label="Post as me"
        onCancel={onClose}
        onConfirm={() => {
          onConfirm();
          onClose();
        }}
      />
    </DialogFrame>
  );
}
