import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { LabelledField } from "@avazal/ui/components/form/labelled-field";
import { Input } from "@avazal/ui/components/inputs/input";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useStore } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { closeChannelDialog } from "@/chat/channels/channel-dialogs";
import { failureReason } from "@/chat/composer/sending/send-failure";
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
    <DialogPanel
      onClose={closeChannelDialog}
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
            <LabelledField htmlFor="section-name" label="Name">
              <Input
                id="section-name"
                maxLength={NAME_MAX}
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder="e.g. Projects"
                value={field.state.value}
              />
            </LabelledField>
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
    </DialogPanel>
  );
}
