import type { Member, Usergroup } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { UsergroupCommand } from "@avazal/schema/chat/usergroups";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { Schema } from "effect";
import { useState } from "react";
import { MemberPicker } from "@/components/chat/channels/members/member-picker";
import { useGroupWrite } from "@/components/chat/directory/groups/use-group-write";
import { OperationFailure } from "@/components/chat/feedback/operation-failure";

const EMPTY = new Set<string>();
const eligible = (member: Member) =>
  member.kind === "person" && !member.guest && !member.deleted;
const validCommand = Schema.is(UsergroupCommand);

export function GroupMembersDialog({
  group,
  members,
  onClose,
  workspaceId,
}: {
  readonly group: Usergroup;
  readonly members: readonly Member[];
  readonly onClose: () => void;
  readonly workspaceId: ChatWorkspaceId;
}) {
  const [selection, setPicked] = useState<readonly Member[] | null>(null);
  const memberIds = new Set(group.memberIds);
  const picked =
    selection ?? members.filter((member) => memberIds.has(member.externalId));
  const { save, allowed, unresolved, errorTitle, onRejected } =
    useGroupWrite(onClose);
  const available = new Set(members.map((member) => member.externalId));
  const loaded = group.memberIds.every((id) => available.has(id));
  const command = {
    _tag: "SetMembers",
    id: group.externalId,
    expectedMemberIds: group.memberIds,
    memberIds: picked.map((member) => member.externalId),
  };
  const submit = () => {
    if (
      loaded &&
      allowed &&
      !save.isPending &&
      !unresolved &&
      validCommand(command)
    ) {
      save.mutate(command);
    }
  };
  return (
    <DialogPanel
      onClose={onClose}
      pending={save.isPending}
      title={`Members of ${group.name}`}
      width="picker"
    >
      <MemberPicker
        disabled={save.isPending}
        eligible={eligible}
        existing={EMPTY}
        onChange={setPicked}
        picked={picked}
        workspaceId={workspaceId}
      />
      {loaded ? null : (
        <p className="text-ink-subtle text-xs">
          Some members could not be loaded. Refresh the directory before
          editing.
        </p>
      )}
      {picked.length === 0 ? (
        <p className="text-ink-subtle text-xs">
          Keep at least one member, or disable the group instead.
        </p>
      ) : null}
      {save.isError ? (
        <OperationFailure
          error={save.error}
          onConfirmed={onClose}
          onRejected={onRejected}
          title={errorTitle}
        />
      ) : null}
      <DialogFooter
        disabled={unresolved || !(loaded && allowed && validCommand(command))}
        label="Save members"
        onCancel={onClose}
        onConfirm={submit}
        pending={save.isPending}
      />
    </DialogPanel>
  );
}
