import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { Checkbox } from "@avazal/ui/components/inputs/checkbox";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useStore } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { isChannelName } from "@/chat/channels/channel-admin";
import { restoreChannelDialogFocus } from "@/chat/channels/channel-dialogs";
import { useChannelActions } from "@/chat/channels/use-channel-actions";
import { failureReason } from "@/chat/composer/sending/send-failure";
import { ChannelNameField } from "@/components/chat/channels/create/channel-name-field";
import { TemplateLinkRow } from "@/components/chat/channels/featured-workflows/template-link-row";
import { FIELD_LABEL } from "@/components/chat/field-styles";
import { useServiceLabel } from "@/components/chat/shell/chat-context";
import { INLINE_ERRORS } from "@/errors/error-policy";

export function CreateChannelNameStep({
  onClose,
  onCreated,
  workspaceId,
}: {
  readonly onClose: () => void;
  readonly onCreated: (conversation: Conversation) => void;
  readonly workspaceId: ChatWorkspaceId;
}) {
  const { create } = useChannelActions(workspaceId);
  const service = useServiceLabel() ?? "Slack";
  const save = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: (body: Parameters<typeof create>[0]) => create(body),
    onSuccess: onCreated,
  });
  const form = useAppForm({
    defaultValues: { name: "", private: false },
    onSubmit: ({ value }) => {
      if (!isChannelName(value.name) || save.isPending) {
        return;
      }
      return save.mutateAsync(value).catch(() => undefined);
    },
  });
  const name = useStore(form.store, (state) => state.values.name);
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  return (
    <DialogPanel
      finalFocus={restoreChannelDialogFocus}
      onClose={onClose}
      pending={save.isPending}
      title="Create a channel"
      width="form"
    >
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
                error={save.isError ? failureReason(save.error, service) : null}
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
              className="flex items-start gap-2"
              htmlFor="create-channel-private"
            >
              <Checkbox
                checked={field.state.value}
                className="mt-0.5"
                id="create-channel-private"
                onCheckedChange={(checked) =>
                  field.handleChange(checked === true)
                }
              />
              <span className="flex flex-1 flex-col gap-1">
                <span className="font-medium text-ink-secondary text-label">
                  Make private
                </span>
                <span className="text-ink-muted text-xs">
                  Only invited people can find it. Can't be made public later.
                </span>
              </span>
            </label>
          )}
        </form.Field>
        <TemplateLinkRow />
        <DialogFooter
          disabled={!isChannelName(name)}
          label="Next"
          onCancel={onClose}
          onConfirm={submit}
          pending={save.isPending}
        >
          Step 1 of 2
        </DialogFooter>
      </form>
    </DialogPanel>
  );
}
