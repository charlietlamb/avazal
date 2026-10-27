import type { Conversation, Member } from "@avazal/schema/chat";
import { DialogFrame } from "@avazal/ui/components/dialog-frame";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { plural } from "@avazal/ui/lib/plural";
import { useStore } from "@tanstack/react-form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { restoreChannelDialogFocus } from "@/chat/channel-dialogs";
import { failureReason } from "@/chat/composer/send-failure";
import { useDirectoryBackend } from "@/chat/directory-backend";
import { conversationMembersQuery } from "@/chat/directory-queries";
import { useChannelActions } from "@/chat/use-channel-actions";
import { LinkOutNote } from "@/components/chat/channels/link-out-note";
import { MemberPicker } from "@/components/chat/channels/member-picker";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatDialog } from "@/components/chat/chat-dialog";

export function AddPeopleDialog({
  cancelLabel = "Cancel",
  conversation,
  onClose,
  step,
}: {
  readonly cancelLabel?: string;
  readonly conversation: Conversation;
  readonly onClose: () => void;
  readonly step?: string;
}) {
  const { capabilities } = useChatDirectory();
  const backend = useDirectoryBackend();
  const members = useQuery(
    conversationMembersQuery(backend, conversation.workspaceId, conversation.id)
  );
  const { invite } = useChannelActions(conversation.workspaceId);
  const save = useMutation({
    mutationFn: (picked: readonly Member[]) =>
      invite({
        conversationId: conversation.id,
        memberIds: picked.map((member) => member.externalId),
      }),
    onSuccess: onClose,
  });
  const form = useAppForm({
    defaultValues: { picked: [] as Member[] },
    onSubmit: ({ value }) => {
      if (value.picked.length === 0 || save.isPending) {
        return;
      }
      return save.mutateAsync(value.picked).catch(() => undefined);
    },
  });
  const count = useStore(form.store, (state) => state.values.picked.length);
  const existing = new Set(
    (members.data?.members ?? []).map((member) => member.externalId)
  );
  const provider = capabilities?.linkOut?.label;
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  return (
    <ChatDialog
      description="They'll see the full history, in Slack too."
      finalFocus={restoreChannelDialogFocus}
      onClose={onClose}
      open
      pending={save.isPending}
      title={`Add people to #${conversation.name}`}
      width="picker"
    >
      <form
        className="contents"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <form.Field name="picked">
          {(field) => (
            <MemberPicker
              existing={existing}
              onChange={(picked) => field.handleChange([...picked])}
              picked={field.state.value}
              workspaceId={conversation.workspaceId}
            />
          )}
        </form.Field>
        {provider === undefined || step !== undefined ? null : (
          <LinkOutNote to={conversation.id}>Invite external people</LinkOutNote>
        )}
        {save.isError ? (
          <DialogFrame.Failure
            reason={failureReason(save.error, provider ?? "The chat service")}
            title="Couldn't add people"
          />
        ) : null}
        <DialogFooter
          cancelLabel={cancelLabel}
          disabled={count === 0}
          label={`Add ${plural(count, "person", "people")}`}
          onCancel={onClose}
          onConfirm={submit}
          pending={save.isPending}
          pendingLabel="Adding…"
        >
          {step}
        </DialogFooter>
      </form>
    </ChatDialog>
  );
}
