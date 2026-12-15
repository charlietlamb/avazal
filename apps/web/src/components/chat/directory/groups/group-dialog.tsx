import type { Usergroup } from "@avazal/schema/chat/chat";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { Input } from "@avazal/ui/components/inputs/input";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { Fragment, useId } from "react";
import { ChatDialogForm } from "@/components/chat/chat-dialog-form";
import { SlackPermissionNotice } from "@/components/chat/connect/slack-permission-notice";
import {
  groupCommand,
  groupDraft,
} from "@/components/chat/directory/groups/group-command";
import { useGroupWrite } from "@/components/chat/directory/groups/use-group-write";
import { OperationFailure } from "@/components/chat/feedback/operation-failure";
import { FIELD_LABEL } from "@/components/chat/field-styles";

const GROUP_FIELDS = [
  { field: "name", label: "Name", maxLength: 80 },
  { field: "handle", label: "Mention handle", maxLength: 80 },
  { field: "description", label: "Description", maxLength: 500 },
] as const;

export function GroupDialog({
  group,
  onClose,
}: {
  readonly group: Usergroup | null;
  readonly onClose: () => void;
}) {
  const { save, allowed, unresolved, errorTitle, onRejected } =
    useGroupWrite(onClose);
  const handleHint = useId();
  const form = useAppForm({
    defaultValues: groupDraft(group),
    onSubmit: ({ value }) => {
      const command = groupCommand(group, value);
      if (command !== null && !save.isPending && !unresolved && allowed) {
        save.mutate(command);
      }
    },
  });
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  return (
    <DialogPanel
      onClose={onClose}
      pending={save.isPending}
      title={group ? "Edit user group" : "Create user group"}
      width="picker"
    >
      <ChatDialogForm onSubmit={submit}>
        {GROUP_FIELDS.map(({ field, label, maxLength }) => {
          const id = `group-${field}`;
          const mention = field === "handle";
          return (
            <Fragment key={field}>
              <label className={FIELD_LABEL} htmlFor={id}>
                {label}
              </label>
              <form.Field name={field}>
                {(input) => (
                  <Input
                    aria-describedby={mention ? handleHint : undefined}
                    autoFocus={field === "name"}
                    disabled={save.isPending}
                    id={id}
                    maxLength={maxLength}
                    onChange={(event) => input.handleChange(event.target.value)}
                    placeholder={mention ? "engineering" : undefined}
                    value={input.state.value}
                  />
                )}
              </form.Field>
              {mention ? (
                <p className="text-ink-subtle text-xs" id={handleHint}>
                  Use lowercase letters, numbers, hyphens or underscores.
                </p>
              ) : null}
            </Fragment>
          );
        })}
        {allowed ? null : (
          <SlackPermissionNotice purpose="manage user groups" />
        )}
        {save.isError ? (
          <OperationFailure
            error={save.error}
            onConfirmed={onClose}
            onRejected={onRejected}
            title={errorTitle}
          />
        ) : null}
        <form.Subscribe
          selector={(state) => groupCommand(group, state.values) !== null}
        >
          {(valid) => (
            <DialogFooter
              disabled={unresolved || !(valid && allowed)}
              label={group ? "Save changes" : "Create group"}
              onCancel={onClose}
              onConfirm={submit}
              pending={save.isPending}
            />
          )}
        </form.Subscribe>
      </ChatDialogForm>
    </DialogPanel>
  );
}
