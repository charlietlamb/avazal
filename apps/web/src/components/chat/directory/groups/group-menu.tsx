import type { Member, Usergroup } from "@avazal/schema/chat/chat";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { Data } from "effect";
import { useState } from "react";
import { failureReason } from "@/chat/composer/sending/send-failure";
import { DotsIcon } from "@/components/chat/chat-icons";
import { GroupDialog } from "@/components/chat/directory/groups/group-dialog";
import { GroupMembersDialog } from "@/components/chat/directory/groups/group-members-dialog";
import { useGroupWrite } from "@/components/chat/directory/groups/use-group-write";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

class UsergroupStateUnconfirmed extends Data.TaggedError(
  "UsergroupStateUnconfirmed"
)<{
  readonly message: string;
}> {}

class UsergroupStateChangeFailed extends Data.TaggedError(
  "UsergroupStateChangeFailed"
)<{
  readonly cause: unknown;
  readonly message: string;
}> {}

export function GroupMenu({
  group,
  members,
}: {
  readonly group: Usergroup;
  readonly members: readonly Member[];
}) {
  const { provider, workspaceId } = useChatDirectory();
  const [dialog, setDialog] = useState<"edit" | "members" | "state" | null>(
    null
  );
  const { save, allowed, unresolved } = useGroupWrite(() => setDialog(null));
  if (provider !== "slack" || workspaceId === null) {
    return null;
  }
  const close = () => setDialog(null);
  const changeState = () => {
    if (unresolved) {
      return Promise.reject(
        new UsergroupStateUnconfirmed({
          message:
            "Refresh the group to confirm its current state before trying again.",
        })
      );
    }
    return save
      .mutateAsync({
        _tag: group.disabled ? "Enable" : "Disable",
        id: group.externalId,
      })
      .then(
        () => undefined,
        (error: unknown) => {
          throw new UsergroupStateChangeFailed({
            cause: error,
            message: failureReason(error, "Slack"),
          });
        }
      );
  };
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Manage ${group.name}`}
          className="flex size-7 items-center justify-center rounded-item text-icon hover:bg-menu-selected"
        >
          <DotsIcon className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => setDialog("edit")}>
            Edit group
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!allowed || group.disabled}
            onClick={() => setDialog("members")}
          >
            Edit members
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!allowed}
            onClick={() => setDialog("state")}
          >
            {group.disabled ? "Enable group" : "Disable group"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DialogPresence value={dialog === "edit"}>
        {() => <GroupDialog group={group} onClose={close} />}
      </DialogPresence>
      <DialogPresence value={dialog === "members"}>
        {() => (
          <GroupMembersDialog
            group={group}
            members={members}
            onClose={close}
            workspaceId={workspaceId}
          />
        )}
      </DialogPresence>
      <DialogPresence value={dialog === "state"}>
        {() => (
          <ConfirmDialog
            confirmLabel={group.disabled ? "Enable group" : "Disable group"}
            description={
              group.disabled
                ? "People can mention this user group again."
                : "The group will stop receiving mentions. You can enable it again later."
            }
            onClose={close}
            onConfirm={changeState}
            title={`${group.disabled ? "Enable" : "Disable"} ${group.name}?`}
            tone={group.disabled ? "brand" : "destructive"}
          />
        )}
      </DialogPresence>
    </>
  );
}
