import type { Conversation, Member } from "@avazal/schema/chat/chat";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { plural } from "@avazal/ui/lib/text/plural";
import { useStore } from "@tanstack/react-form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { restoreChannelDialogFocus } from "@/chat/channels/channel-dialogs";
import { useChannelActions } from "@/chat/channels/use-channel-actions";
import { useOperationOutcome } from "@/chat/data/use-operation-outcome";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { conversationMembersQuery } from "@/chat/directory/directory-queries";
import { LinkOutNote } from "@/components/chat/channels/link-out-note";
import { MemberPicker } from "@/components/chat/channels/members/member-picker";
import { ChatDialog } from "@/components/chat/chat-dialog";
import { OperationFailure } from "@/components/chat/feedback/operation-failure";
import {
  useChatDirectory,
  useServiceLabel,
} from "@/components/chat/shell/chat-context";
import { INLINE_ERRORS } from "@/errors/error-policy";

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
  const { operations } = useChatDirectory();
  const backend = useDirectoryBackend();
  const members = useQuery(
    conversationMembersQuery(backend, conversation.workspaceId, conversation.id)
  );
  const { invite } = useChannelActions(conversation.workspaceId);
  const save = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: (picked: readonly Member[]) =>
      invite({
        conversationId: conversation.id,
        memberIds: picked.map((member) => member.externalId),
      }),
    retry: false,
    onSuccess: onClose,
  });
  const { unresolved, onRejected } = useOperationOutcome(save.error);
  const allowed =
    !conversation.archived &&
    (operations === undefined || operations.invite._tag === "Available");
  const ready = allowed && members.isSuccess && !unresolved;
  const form = useAppForm({
    defaultValues: { picked: [] as Member[] },
    onSubmit: ({ value }) => {
      if (value.picked.length === 0 || save.isPending || !ready) {
        return;
      }
      return save.mutateAsync(value.picked).catch(() => undefined);
    },
  });
  const count = useStore(form.store, (state) => state.values.picked.length);
  const existing = new Set(
    (members.data?.members ?? []).map((member) => member.externalId)
  );
  const provider = useServiceLabel() ?? undefined;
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
              disabled={save.isPending}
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
        {members.isError ? (
          <DialogFrame.Failure
            reason="Refresh before inviting people."
            title="Could not load members"
          />
        ) : null}
        {allowed ? null : (
          <p className="text-ink-subtle text-xs">
            Invitations are not available with your current access.
          </p>
        )}
        {save.isError ? (
          <OperationFailure
            error={save.error}
            onConfirmed={onClose}
            onRejected={onRejected}
            title={
              unresolved
                ? "Refresh to confirm the invitation"
                : "Couldn't add people"
            }
          />
        ) : null}
        <DialogFooter
          cancelLabel={cancelLabel}
          disabled={count === 0 || !ready}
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
