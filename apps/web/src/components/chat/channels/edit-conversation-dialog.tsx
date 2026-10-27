import type { Conversation } from "@avazal/schema/chat";
import type { UpdateConversationRequest } from "@avazal/schema/chat-channels-api";
import { Button } from "@avazal/ui/components/button";
import { KbdChord } from "@avazal/ui/components/kbd";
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
import { CHANNEL_TEXT_MAX, isChannelName } from "@/chat/channel-admin";
import type { EditField } from "@/chat/channel-dialogs";
import { failureReason } from "@/chat/composer/send-failure";
import { useChannelActions } from "@/chat/use-channel-actions";
import { ChannelNameField } from "@/components/chat/channels/channel-name-field";
import {
  DIALOG_DESCRIPTION,
  FIELD,
  FIELD_COUNT,
  FIELD_HINT,
} from "@/components/chat/channels/field-styles";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  DIALOG_BUTTON,
  DIALOG_FRAME,
  DIALOG_TITLE,
} from "@/components/chat/delete-message-dialog";

const COPY: Record<
  EditField,
  {
    readonly title: string;
    readonly description: (provider: string | null) => string;
  }
> = {
  name: {
    title: "Rename channel",
    description: (provider) =>
      provider === null
        ? "The new name shows for everyone."
        : `The new name shows for everyone, in ${provider} too.`,
  },
  topic: {
    title: "Edit topic",
    description: (provider) =>
      provider === null
        ? "Shown next to the name."
        : `Shown next to the name. ${provider} posts a short note in the channel.`,
  },
  purpose: {
    title: "Edit description",
    description: () => "Tell people what this channel is for.",
  },
};

const bodyFor = (
  field: EditField,
  value: string
): UpdateConversationRequest => {
  switch (field) {
    case "name":
      return { name: value };
    case "topic":
      return { topic: value.trim() };
    default:
      return { purpose: value.trim() };
  }
};

const TEXT_HEIGHT: Record<Exclude<EditField, "name">, string> = {
  topic: "h-16",
  purpose: "h-21",
};

function EditForm({
  conversation,
  field,
  onClose,
}: {
  readonly conversation: Conversation;
  readonly field: EditField;
  readonly onClose: () => void;
}) {
  const { capabilities } = useChatDirectory();
  const { update } = useChannelActions(conversation.workspaceId);
  const save = useMutation({
    mutationFn: (value: string) =>
      update({
        conversationId: conversation.id,
        body: bodyFor(field, value),
      }),
    onSuccess: onClose,
  });
  const form = useAppForm({
    defaultValues: { value: conversation[field] ?? "" },
    onSubmit: ({ value }) =>
      save.mutateAsync(value.value).catch(() => undefined),
  });
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  useShortcut("enter", { meta: true, onTrigger: submit });
  const service = capabilities?.linkOut?.label ?? "The chat service";
  const error = save.isError ? failureReason(save.error, service) : null;
  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <form.Field name="value">
        {(input) =>
          field === "name" ? (
            <ChannelNameField
              error={error}
              id="channel-name"
              onChange={input.handleChange}
              value={input.state.value}
            />
          ) : (
            <div className="flex flex-col gap-1.5">
              <textarea
                aria-label={COPY[field].title}
                autoFocus
                className={cn(
                  FIELD,
                  TEXT_HEIGHT[field],
                  "shrink-0 resize-none px-2.5 py-2 text-ink text-label outline-none placeholder:text-ink-subtle"
                )}
                maxLength={CHANNEL_TEXT_MAX}
                onChange={(event) => input.handleChange(event.target.value)}
                value={input.state.value}
              />
              <p
                className={cn(
                  "flex justify-end gap-2",
                  error === null
                    ? FIELD_COUNT
                    : cn(FIELD_HINT, "text-destructive")
                )}
              >
                {error ?? `${CHANNEL_TEXT_MAX - input.state.value.length} left`}
              </p>
            </div>
          )
        }
      </form.Field>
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
            [state.values.value, state.isSubmitting] as const
          }
        >
          {([value, submitting]) => (
            <Button
              className={DIALOG_BUTTON}
              disabled={
                submitting || (field === "name" && !isChannelName(value))
              }
              size="mail"
              type="submit"
              variant="brand"
            >
              Save
              <KbdChord aria-hidden keys="mod+enter" variant="brand-label" />
            </Button>
          )}
        </form.Subscribe>
      </div>
    </form>
  );
}

export function EditConversationDialog({
  conversation,
  field,
  onClose,
}: {
  readonly conversation: Conversation;
  readonly field: EditField;
  readonly onClose: () => void;
}) {
  const { capabilities } = useChatDirectory();
  const copy = COPY[field];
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
        <div className="flex flex-col gap-1">
          <DialogTitle className={DIALOG_TITLE}>{copy.title}</DialogTitle>
          <DialogDescription className={DIALOG_DESCRIPTION}>
            {copy.description(capabilities?.linkOut?.label ?? null)}
          </DialogDescription>
        </div>
        <EditForm conversation={conversation} field={field} onClose={onClose} />
      </DialogContent>
    </Dialog>
  );
}
