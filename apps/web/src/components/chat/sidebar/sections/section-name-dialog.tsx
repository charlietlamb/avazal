import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useStore } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { closeChannelDialog } from "@/chat/channels/channel-dialogs";
import { failureReason } from "@/chat/composer/sending/send-failure";
import { ChatDialog } from "@/components/chat/chat-dialog";
import { ChatTextField } from "@/components/chat/chat-text-field";
import { useServiceName } from "@/components/chat/shell/chat-context";
import { sectionNameReady } from "@/components/chat/sidebar/sections/section-name-ready";
import { INLINE_ERRORS } from "@/errors/error-policy";

const NAME_MAX = 80;

export function SectionNameDialog({
  confirmLabel,
  initial,
  onSave,
  title,
}: {
  readonly confirmLabel: string;
  readonly initial: string;
  readonly onSave: (name: string) => Promise<unknown>;
  readonly title: string;
}) {
  const service = useServiceName();
  const save = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: onSave,
    onSuccess: closeChannelDialog,
  });
  const form = useAppForm({
    defaultValues: { name: initial },
    onSubmit: ({ value }) => {
      if (!sectionNameReady(value.name, initial) || save.isPending) {
        return;
      }
      return save.mutateAsync(value.name.trim()).catch(() => undefined);
    },
  });
  const name = useStore(form.store, (state) => state.values.name);
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  return (
    <ChatDialog
      description="Sections group channels and direct messages in your sidebar. Only you see them."
      onClose={closeChannelDialog}
      open
      pending={save.isPending}
      title={title}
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
            <ChatTextField
              autoFocus
              boxClassName="h-8 px-2.5"
              id="section-name"
              label="Name"
              maxLength={NAME_MAX}
              onValue={field.handleChange}
              placeholder="e.g. Projects"
              value={field.state.value}
            />
          )}
        </form.Field>
        {save.isError ? (
          <DialogFrame.Failure
            reason={failureReason(save.error, service)}
            title={`Couldn't ${confirmLabel.toLowerCase()} the section`}
          />
        ) : null}
        <DialogFooter
          disabled={!sectionNameReady(name, initial)}
          label={confirmLabel}
          onCancel={closeChannelDialog}
          onConfirm={submit}
          pending={save.isPending}
          pendingLabel="Saving…"
        />
      </form>
    </ChatDialog>
  );
}
