import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { cn } from "@avazal/ui/lib/utils";
import { useStore } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { closeChannelDialog } from "@/chat/channel-dialogs";
import {
  FIELD,
  FIELD_INPUT,
  FIELD_LABEL,
} from "@/components/chat/channels/field-styles";
import { ChatDialog } from "@/components/chat/chat-dialog";
import { sectionNameReady } from "@/components/chat/section-name-ready";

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
  const save = useMutation({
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
        <div className="flex flex-col gap-1.5">
          <label className={FIELD_LABEL} htmlFor="section-name">
            Name
          </label>
          <div className={cn(FIELD, "flex h-8 items-center px-2.5")}>
            <form.Field name="name">
              {(field) => (
                <input
                  autoFocus
                  className={FIELD_INPUT}
                  id="section-name"
                  maxLength={NAME_MAX}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder="e.g. Projects"
                  value={field.state.value}
                />
              )}
            </form.Field>
          </div>
        </div>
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
