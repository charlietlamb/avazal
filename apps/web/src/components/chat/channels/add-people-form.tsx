import type { Conversation, Member } from "@avazal/schema/chat";
import { Button } from "@avazal/ui/components/button";
import { KbdChord } from "@avazal/ui/components/kbd";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { useShortcut } from "@avazal/ui/hooks/use-shortcut";
import { useMutation, useQuery } from "@tanstack/react-query";
import { failureReason } from "@/chat/composer/send-failure";
import { useDirectoryBackend } from "@/chat/directory-backend";
import { conversationMembersQuery } from "@/chat/directory-queries";
import { useChannelActions } from "@/chat/use-channel-actions";
import { LinkOutNote } from "@/components/chat/channels/link-out-note";
import { MemberPicker } from "@/components/chat/channels/member-picker";
import { useChatDirectory } from "@/components/chat/chat-context";
import { InfoIcon } from "@/components/chat/chat-icons";
import { DIALOG_BUTTON } from "@/components/chat/delete-message-dialog";

export function AddPeopleForm({
  cancelLabel,
  conversation,
  onDone,
  submitLabel,
  withExternalNote,
}: {
  readonly cancelLabel: string;
  readonly conversation: Conversation;
  readonly onDone: () => void;
  readonly submitLabel: (count: number) => string;
  readonly withExternalNote: boolean;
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
    onSuccess: onDone,
  });
  const form = useAppForm({
    defaultValues: { picked: [] as readonly Member[] },
    onSubmit: ({ value }) =>
      value.picked.length === 0
        ? undefined
        : save.mutateAsync(value.picked).catch(() => undefined),
  });
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  useShortcut("enter", { meta: true, onTrigger: submit });
  const provider = capabilities?.linkOut?.label ?? null;
  const existing = new Set(
    (members.data?.members ?? []).map((member) => member.externalId)
  );
  return (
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
            onChange={field.handleChange}
            picked={field.state.value}
            workspaceId={conversation.workspaceId}
          />
        )}
      </form.Field>
      {save.isError ? (
        <p className="flex items-center gap-2 text-destructive text-xs">
          <InfoIcon className="shrink-0" />
          {failureReason(save.error, provider ?? "The chat service")}
        </p>
      ) : null}
      {withExternalNote && provider !== null && !save.isError ? (
        <p className="flex items-center gap-2 text-ink-subtle text-xs">
          <InfoIcon className="shrink-0" />
          <span className="flex-1">
            People from other companies are invited in {provider}.
          </span>
          <LinkOutNote className="font-normal" to={conversation.id}>
            Invite external
          </LinkOutNote>
        </p>
      ) : null}
      <div className="flex justify-end gap-2 pt-1">
        <Button
          className={DIALOG_BUTTON}
          onClick={onDone}
          size="mail"
          type="button"
          variant="line"
        >
          {cancelLabel}
        </Button>
        <form.Subscribe
          selector={(state) =>
            [state.values.picked.length, state.isSubmitting] as const
          }
        >
          {([count, submitting]) => (
            <Button
              className={DIALOG_BUTTON}
              disabled={count === 0 || submitting}
              size="mail"
              type="submit"
              variant="brand"
            >
              {submitLabel(count)}
              <KbdChord aria-hidden keys="mod+enter" variant="brand-label" />
            </Button>
          )}
        </form.Subscribe>
      </div>
    </form>
  );
}
