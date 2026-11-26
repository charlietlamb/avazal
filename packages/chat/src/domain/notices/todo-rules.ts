import type { ChatFeedEvent } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { NoticeKind } from "@avazal/schema/chat/notices/notice-settings";
import type { TaskChange } from "@avazal/schema/tasks/task-change";

export type TaskChanged = Extract<ChatFeedEvent, { _tag: "task.changed" }>;

const MINE_KIND: Readonly<Record<TaskChange, NoticeKind>> = {
  assigned: "todoOther",
  status: "todoStatus",
  completed: "todoStatus",
  commented: "todoComment",
  edited: "todoOther",
};

const isMine = (change: TaskChanged, me: ExternalId) =>
  change.creatorId === me || change.assigneeIds.includes(me);

export const todoNoticeKind = (
  change: TaskChanged,
  me: ExternalId,
  onMyList: boolean
): NoticeKind | null => {
  if (change.actorId === me) {
    return null;
  }
  if (change.change === "assigned" && change.assigneeIds.includes(me)) {
    return "todoAssigned";
  }
  if (isMine(change, me)) {
    return MINE_KIND[change.change];
  }
  return onMyList ? "todoOther" : null;
};

const VERBS: Readonly<Record<TaskChange, string>> = {
  assigned: "assigned",
  status: "changed the status of",
  completed: "completed",
  commented: "commented on",
  edited: "edited",
};

export const todoNoticeText = ({
  actor,
  change,
  kind,
  listTitle,
  title,
}: {
  readonly actor: string;
  readonly change: TaskChange;
  readonly kind: NoticeKind;
  readonly listTitle: string;
  readonly title: string;
}) => ({
  title:
    kind === "todoAssigned"
      ? `${actor} assigned you`
      : `${actor} ${VERBS[change]} a todo`,
  body: `${title} · ${listTitle}`,
});
