import type { Conversation, Member } from "@avazal/schema/chat/chat";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { plural } from "@avazal/ui/lib/text/plural";
import { useStore } from "@tanstack/react-form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { restoreChannelDialogFocus } from "@/chat/channels/channel-dialogs";
import { AUDIENCE, type InviteAudience } from "@/chat/channels/invite-audience";
import { useChannelActions } from "@/chat/channels/use-channel-actions";
import { useOperationOutcome } from "@/chat/data/use-operation-outcome";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { conversationMembersQuery } from "@/chat/directory/directory-queries";
import { LinkOutNote } from "@/components/chat/channels/link-out-note";
import { MemberPicker } from "@/components/chat/channels/members/member-picker";
import { OperationFailure } from "@/components/chat/feedback/operation-failure";
import {
  useChatDirectory,
  useServiceLabel,
} from "@/components/chat/shell/chat-context";
import { INLINE_ERRORS } from "@/errors/error-policy";

export function AddPeopleDialog({
  audience = "people",
  cancelLabel = "Cancel",
  conversation,
  onClose,
  step,
}: {
  readonly audience?: InviteAudience;
  readonly cancelLabel?: string;
  readonly conversation: Conversation;
  readonly onClose: () => void;
  readonly step?: string;
}) {
  const copy = AUDIENCE[audience];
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
    <DialogPanel
      description={copy.description}
      finalFocus={restoreChannelDialogFocus}
      onClose={onClose}
      pending={save.isPending}
      title={`${copy.title} #${conversation.name}`}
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
              audience={audience}
              disabled={save.isPending}
              existing={existing}
              onChange={(picked) => field.handleChange([...picked])}
              picked={field.state.value}
              workspaceId={conversation.workspaceId}
            />
          )}
        </form.Field>
        {provider === undefined || step !== undefined || !copy.groups ? null : (
          <LinkOutNote to={conversation.id}>Invite external people</LinkOutNote>
        )}
        {members.isError ? (
          <DialogFrame.Failure
            reason={`Refresh before adding ${copy.many}.`}
            title="Could not load members"
          />
        ) : null}
        {allowed ? null : (
          <p className="text-ink-subtle text-xs">
            {`Adding ${copy.many} isn't available with your current access.`}
          </p>
        )}
        {save.isError ? (
          <OperationFailure
            error={save.error}
            onConfirmed={onClose}
            onRejected={onRejected}
            title={
              unresolved ? "Refresh to confirm the invitation" : copy.failed
            }
          />
        ) : null}
        <DialogFooter
          cancelLabel={cancelLabel}
          disabled={count === 0 || !ready}
          label={
            count === 0
              ? `Add ${copy.many}`
              : `Add ${plural(count, copy.one, copy.many)}`
          }
          onCancel={onClose}
          onConfirm={submit}
          pending={save.isPending}
          pendingLabel="Adding…"
        >
          {step}
        </DialogFooter>
      </form>
    </DialogPanel>
  );
}
