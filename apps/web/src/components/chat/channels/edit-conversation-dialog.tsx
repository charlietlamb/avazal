import type { UpdateConversationRequest } from "@avazal/schema/chat/api/channels";
import type { Conversation } from "@avazal/schema/chat/chat";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { FIELD_SURFACE } from "@avazal/ui/lib/field";
import { cn } from "@avazal/ui/lib/utils";
import { useStore } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { CHANNEL_TEXT_MAX, isChannelName } from "@/chat/channels/channel-admin";
import type { EditField } from "@/chat/channels/channel-dialogs";
import { useChannelActions } from "@/chat/channels/use-channel-actions";
import { failureReason } from "@/chat/composer/sending/send-failure";
import { ChannelNameField } from "@/components/chat/channels/create/channel-name-field";
import { FIELD_COUNT, FIELD_LABEL } from "@/components/chat/field-styles";
import { useServiceName } from "@/components/chat/shell/chat-context";
import { INLINE_ERRORS } from "@/errors/error-policy";

const COPY = {
  name: {
    title: "Rename channel",
    label: "Name",
    description: "The new name shows for everyone, in Slack too.",
  },
  topic: {
    title: "Edit topic",
    label: "Topic",
    description:
      "Shown next to the name. Slack posts a short note in the channel.",
  },
  purpose: {
    title: "Edit description",
    label: "Description",
    description: "Tell people what this channel is for.",
  },
} as const;

const bodyFor = (
  field: EditField,
  value: string
): UpdateConversationRequest => {
  switch (field) {
    case "name":
      return { name: value };
    case "topic":
      return { topic: value.trim() };
    case "purpose":
      return { purpose: value.trim() };
    default:
      return field satisfies never;
  }
};

export function EditConversationDialog({
  conversation,
  field,
  onClose,
}: {
  readonly conversation: Conversation;
  readonly field: EditField;
  readonly onClose: () => void;
}) {
  const service = useServiceName();
  const { update } = useChannelActions(conversation.workspaceId);
  const initial = conversation[field] ?? "";
  const save = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: (value: string) =>
      update({ conversationId: conversation.id, body: bodyFor(field, value) }),
    onSuccess: onClose,
  });
  const form = useAppForm({
    defaultValues: { value: initial },
    onSubmit: ({ value }) => {
      if (
        value.value === initial ||
        save.isPending ||
        (field === "name" && !isChannelName(value.value))
      ) {
        return;
      }
      return save.mutateAsync(value.value).catch(() => undefined);
    },
  });
  const value = useStore(form.store, (state) => state.values.value);
  const copy = COPY[field];
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  return (
    <DialogPanel
      description={copy.description}
      onClose={onClose}
      pending={save.isPending}
      title={copy.title}
      width="form"
    >
      <form
        className="contents"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <form.Field name="value">
          {(input) => (
            <div className="flex flex-col gap-1.5">
              <label className={FIELD_LABEL} htmlFor="channel-value">
                {copy.label}
              </label>
              {field === "name" ? (
                <ChannelNameField
                  error={null}
                  id="channel-value"
                  onChange={input.handleChange}
                  value={input.state.value}
                />
              ) : (
                <textarea
                  autoFocus
                  className={cn(
                    FIELD_SURFACE,
                    "resize-none px-2.5 py-1.5 text-ink text-label outline-none",
                    field === "topic" ? "h-8" : "h-24"
                  )}
                  id="channel-value"
                  maxLength={CHANNEL_TEXT_MAX}
                  onChange={(event) => input.handleChange(event.target.value)}
                  value={input.state.value}
                />
              )}
              {field === "name" ? null : (
                <span className={cn(FIELD_COUNT, "text-right")}>
                  {input.state.value.length} / {CHANNEL_TEXT_MAX}
                </span>
              )}
            </div>
          )}
        </form.Field>
        {save.isError ? (
          <DialogFrame.Failure
            reason={failureReason(save.error, service)}
            title="Couldn't save your changes"
          />
        ) : null}
        <DialogFooter
          disabled={
            value === initial || (field === "name" && !isChannelName(value))
          }
          label="Save"
          onCancel={onClose}
          onConfirm={submit}
          pending={save.isPending}
          pendingLabel="Saving…"
        />
      </form>
    </DialogPanel>
  );
}
