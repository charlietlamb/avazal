import type { Usergroup } from "@avazal/schema/chat";
import { UsergroupCommand } from "@avazal/schema/chat-usergroups";
import { Button } from "@avazal/ui/components/button";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { Schema } from "effect";
import { useState } from "react";
import { FIELD, FIELD_LABEL } from "@/components/chat/channels/field-styles";
import { ChatDialog } from "@/components/chat/chat-dialog";
import { OperationFailure } from "@/components/chat/operation-failure";
import { startChatConnect } from "@/errors/show-error-toast";
import { useGroupWrite } from "./use-group-write";

const validCommand = Schema.is(UsergroupCommand);

export function GroupDialog({
  group,
  onClose,
}: {
  readonly group: Usergroup | null;
  readonly onClose: () => void;
}) {
  const [name, setName] = useState(group?.name ?? "");
  const [handle, setHandle] = useState(group?.handle ?? "");
  const [description, setDescription] = useState(group?.description ?? "");
  const { save, allowed, unresolved, errorTitle, onRejected } =
    useGroupWrite(onClose);
  const command = group
    ? {
        _tag: "Update",
        id: group.externalId,
        name: name.trim(),
        handle,
        description,
      }
    : { _tag: "Create", name: name.trim(), handle, description };
  const valid = validCommand(command);
  const submit = () => {
    if (validCommand(command) && !save.isPending && !unresolved && allowed) {
      save.mutate(command);
    }
  };
  return (
    <ChatDialog
      onClose={onClose}
      open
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
        <input
          autoFocus
          className={FIELD}
          disabled={save.isPending}
          id="group-name"
          maxLength={80}
          onChange={(event) => setName(event.target.value)}
          value={name}
        />
        <label className={FIELD_LABEL} htmlFor="group-handle">
          Mention handle
        </label>
        <input
          className={FIELD}
          disabled={save.isPending}
          id="group-handle"
          maxLength={80}
          onChange={(event) => setHandle(event.target.value)}
          placeholder="engineering"
          value={handle}
        />
        <p className="text-ink-subtle text-xs">
          Use lowercase letters, numbers, hyphens or underscores.
        </p>
        <label className={FIELD_LABEL} htmlFor="group-description">
          Description
        </label>
        <input
          className={FIELD}
          disabled={save.isPending}
          id="group-description"
          maxLength={500}
          onChange={(event) => setDescription(event.target.value)}
          value={description}
        />
        {allowed ? null : (
          <div className="flex flex-col items-start gap-2">
            <p className="text-ink-subtle text-xs">
              Reconnect Slack with permission to manage user groups.
            </p>
            <Button
              onClick={() => startChatConnect("slack")}
              size="mail"
              type="button"
              variant="line"
            >
              Reconnect Slack
            </Button>
          </div>
        )}
        {save.isError ? (
          <OperationFailure
            error={save.error}
            onConfirmed={onClose}
            onRejected={onRejected}
            title={errorTitle}
          />
        ) : null}
        <DialogFooter
          disabled={unresolved || !(valid && allowed)}
          label={group ? "Save changes" : "Create group"}
          onCancel={onClose}
          onConfirm={submit}
          pending={save.isPending}
        />
      </form>
    </ChatDialog>
  );
}
