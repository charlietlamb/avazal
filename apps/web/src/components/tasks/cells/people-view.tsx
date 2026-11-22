import type { ExternalId } from "@avazal/schema/chat/ids";
import { cn } from "@avazal/ui/lib/utils";
import { Fragment } from "react";
import { memberName, memberSpeaker } from "@/chat/directory/chat-directory";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import type { CellPlace } from "@/components/tasks/cells/cell-look";

function PersonTile({
  done,
  id,
}: {
  readonly done: boolean;
  readonly id: ExternalId;
}) {
  const { members } = useChatDirectory();
  if (!members.has(id)) {
    return (
      <span
        className="flex size-4.5 shrink-0 items-center justify-center rounded-tile bg-ink-faint font-medium text-3xs text-avatar-ink leading-3"
        data-design="todo-avatar"
      >
        ?
      </span>
    );
  }
  return (
    <span
      className={cn("flex shrink-0", done && "opacity-55")}
      data-design="todo-avatar"
    >
      <ChatAvatar size="row" speaker={memberSpeaker(members, id)} />
    </span>
  );
}

function Person({
  done,
  id,
  muted,
}: {
  readonly done: boolean;
  readonly id: ExternalId;
  readonly muted: boolean;
}) {
  const { members } = useChatDirectory();
  return (
    <>
      <PersonTile done={done} id={id} />
      <span
        className={cn(
          "truncate text-label leading-4.5",
          done ? "text-ink-faint" : "text-ink-body",
          muted && !done && "text-ink-muted"
        )}
      >
        {members.has(id) ? memberName(members, id) : "Unknown"}
      </span>
    </>
  );
}

export function PeopleView({
  done = false,
  ids,
  muted = false,
  place = "sheet",
}: {
  readonly done?: boolean;
  readonly ids: readonly ExternalId[];
  readonly muted?: boolean;
  readonly place?: CellPlace;
}) {
  const [first, ...rest] = ids;
  if (first === undefined) {
    return null;
  }
  if (place === "list") {
    return (
      <span className="flex -space-x-1">
        {ids.map((id) => (
          <PersonTile done={done} id={id} key={id} />
        ))}
      </span>
    );
  }
  if (place === "pane") {
    return ids.map((id, index) => (
      <Fragment key={id}>
        {index === 0 ? null : <span className="w-2 shrink-0" />}
        <Person done={done} id={id} muted={muted} />
      </Fragment>
    ));
  }
  return (
    <>
      <Person done={done} id={first} muted={muted} />
      {rest.length === 0 ? null : (
        <span className="shrink-0 text-ink-subtle text-xs leading-4">
          +{rest.length}
        </span>
      )}
    </>
  );
}
