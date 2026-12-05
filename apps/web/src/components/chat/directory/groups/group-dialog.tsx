import type { Usergroup } from "@avazal/schema/chat/chat";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { Input } from "@avazal/ui/components/inputs/input";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useId } from "react";
import { ChatDialog } from "@/components/chat/chat-dialog";
import { SlackPermissionNotice } from "@/components/chat/connect/slack-permission-notice";
import {
  groupCommand,
  groupDraft,
} from "@/components/chat/directory/groups/group-command";
import { useGroupWrite } from "@/components/chat/directory/groups/use-group-write";
import { OperationFailure } from "@/components/chat/feedback/operation-failure";
import { FIELD_LABEL } from "@/components/chat/field-styles";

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
    <ChatDialog
      onClose={onClose}
      pending={save.isPending}
      title={group ? "Edit user group" : "Create user group"}
      width="picker"
    >
      <form
        className="contents"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <label className={FIELD_LABEL} htmlFor="group-name">
          Name
        </label>
        <form.Field name="name">
          {(field) => (
            <Input
              autoFocus
              disabled={save.isPending}
              id="group-name"
              maxLength={80}
              onChange={(event) => field.handleChange(event.target.value)}
              value={field.state.value}
              variant="inset"
            />
          )}
        </form.Field>
        <label className={FIELD_LABEL} htmlFor="group-handle">
          Mention handle
        </label>
        <form.Field name="handle">
          {(field) => (
            <Input
              aria-describedby={handleHint}
              disabled={save.isPending}
              id="group-handle"
              maxLength={80}
              onChange={(event) => field.handleChange(event.target.value)}
              placeholder="engineering"
              value={field.state.value}
              variant="inset"
            />
          )}
        </form.Field>
        <p className="text-ink-subtle text-xs" id={handleHint}>
          Use lowercase letters, numbers, hyphens or underscores.
        </p>
        <label className={FIELD_LABEL} htmlFor="group-description">
          Description
        </label>
        <form.Field name="description">
          {(field) => (
            <Input
              disabled={save.isPending}
              id="group-description"
              maxLength={500}
              onChange={(event) => field.handleChange(event.target.value)}
              value={field.state.value}
              variant="inset"
            />
          )}
        </form.Field>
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
      </form>
    </ChatDialog>
  );
}
