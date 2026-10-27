import type { Conversation } from "@avazal/schema/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { Button } from "@avazal/ui/components/button";
import { KbdChord } from "@avazal/ui/components/kbd";
import { Switch } from "@avazal/ui/components/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@avazal/ui/components/ui/dialog";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { useShortcut } from "@avazal/ui/hooks/use-shortcut";
import { cn } from "@avazal/ui/lib/utils";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { isChannelName } from "@/chat/channel-admin";
import { patchChatSearch } from "@/chat/chat-view";
import { failureReason } from "@/chat/composer/send-failure";
import { useChannelActions } from "@/chat/use-channel-actions";
import { AddPeopleContent } from "@/components/chat/channels/add-people-dialog";
import { ChannelNameField } from "@/components/chat/channels/channel-name-field";
import {
  DIALOG_DESCRIPTION,
  FIELD_LABEL,
} from "@/components/chat/channels/field-styles";
import { TemplateLinkRow } from "@/components/chat/channels/template-link-row";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  DIALOG_BUTTON,
  DIALOG_FRAME,
  DIALOG_TITLE,
} from "@/components/chat/delete-message-dialog";

const STEP = "shrink-0 text-2xs text-ink-subtle leading-3.5";

function NameStep({
  onClose,
  onCreated,
  workspaceId,
}: {
  readonly onClose: () => void;
  readonly onCreated: (conversation: Conversation) => void;
  readonly workspaceId: ChatWorkspaceId;
}) {
  const { capabilities } = useChatDirectory();
  const { create } = useChannelActions(workspaceId);
  const save = useMutation({
    mutationFn: (body: { readonly name: string; readonly private: boolean }) =>
      create(body),
    onSuccess: onCreated,
  });
  const form = useAppForm({
    defaultValues: { name: "", private: false },
    onSubmit: ({ value }) =>
      isChannelName(value.name)
        ? save.mutateAsync(value).catch(() => undefined)
        : undefined,
  });
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  useShortcut("enter", { meta: true, onTrigger: submit });
  const provider = capabilities?.linkOut?.label ?? null;
  return (
    <>
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-3">
          <DialogTitle className={DIALOG_TITLE}>Create a channel</DialogTitle>
          <span className={STEP}>Step 1 of 2</span>
        </div>
        <DialogDescription className={DIALOG_DESCRIPTION}>
          Channels are where a team talks about one topic.
          {provider === null ? "" : ` It's created in ${provider} too.`}
        </DialogDescription>
      </div>
      <form
        className="contents"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <form.Field name="name">
          {(field) => (
            <div className="flex flex-col gap-1.5">
              <label className={FIELD_LABEL} htmlFor="create-channel-name">
                Name
              </label>
              <ChannelNameField
                error={
                  save.isError
                    ? failureReason(save.error, provider ?? "The chat service")
                    : null
                }
                id="create-channel-name"
                onChange={(value) => {
                  save.reset();
                  field.handleChange(value);
                }}
                value={field.state.value}
              />
            </div>
          )}
        </form.Field>
        <form.Field name="private">
          {(field) => (
            <label
              className="flex items-center gap-3"
              htmlFor="create-channel-private"
            >
              <span className="flex flex-1 flex-col gap-0.5">
                <span className="font-medium text-ink-secondary text-label leading-4">
                  Make private
                </span>
                <span className="text-ink-muted text-xs">
                  Only invited people can find it. Can't be made public later.
                </span>
              </span>
              <Switch
                checked={field.state.value}
                id="create-channel-private"
                onCheckedChange={field.handleChange}
                size="sm"
              />
            </label>
          )}
        </form.Field>
        <TemplateLinkRow />
        <div className="flex justify-end gap-2 pt-1">
          <Button
            className={DIALOG_BUTTON}
            onClick={onClose}
            size="mail"
            type="button"
            variant="line"
          >
            Cancel
          </Button>
          <form.Subscribe
            selector={(state) =>
              [state.values.name, state.isSubmitting] as const
            }
          >
            {([name, submitting]) => (
              <Button
                className={DIALOG_BUTTON}
                disabled={!isChannelName(name) || submitting}
                size="mail"
                type="submit"
                variant="brand"
              >
                Next
                <KbdChord aria-hidden keys="mod+enter" variant="brand-label" />
              </Button>
            )}
          </form.Subscribe>
        </div>
      </form>
    </>
  );
}

export function CreateChannelDialog({
  onClose,
  workspaceId,
}: {
  readonly onClose: () => void;
  readonly workspaceId: ChatWorkspaceId;
}) {
  const navigate = useNavigate();
  const [created, setCreated] = useState<Conversation | null>(null);
  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      open
    >
      <DialogContent
        className={cn(DIALOG_FRAME, "sm:max-w-100")}
        showCloseButton={false}
      >
        {created === null ? (
          <NameStep
            onClose={onClose}
            onCreated={(conversation) => {
              setCreated(conversation);
              navigate({
                to: ".",
                search: patchChatSearch({
                  kind: "conversation",
                  conversationId: conversation.id,
                  threadId: null,
                }),
              }).catch(() => undefined);
            }}
            workspaceId={workspaceId}
          />
        ) : (
          <AddPeopleContent
            conversation={created}
            onClose={onClose}
            step={<span className={STEP}>Step 2 of 2</span>}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
