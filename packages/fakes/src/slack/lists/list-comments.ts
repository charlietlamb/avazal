import { SlackError } from "../http/params";
import type { FakeList, FakeListItem } from "../workspace/surfaces";
import {
  nextTs,
  type SlackMessageJson,
  type WorkspaceState,
} from "../workspace/workspace-state";

const SLACKBOT = "USLACKBOT";

export const commentListOf = (
  workspace: WorkspaceState,
  channel: string
): FakeList | undefined =>
  channel.startsWith("C")
    ? workspace.surfaces.lists.get(`F${channel.slice(1)}`)
    : undefined;

const commentRoot = (list: FakeList, item: FakeListItem) => {
  const comments = item.comments;
  if (comments === undefined) {
    return;
  }
  const users = [
    ...new Set(comments.replies.flatMap((reply) => reply.user ?? [])),
  ];
  const root: SlackMessageJson = {
    type: "message",
    subtype: "list_record_comment",
    user: SLACKBOT,
    text: "A comment was added",
    ts: comments.rootTs,
    thread_ts: comments.rootTs,
    reply_count: comments.replies.length,
    reply_users_count: users.length,
    latest_reply: comments.replies.at(-1)?.ts ?? comments.rootTs,
    reply_users: users.slice(0, 5),
    slack_list: { list_id: list.id, list_record_id: item.id },
  };
  return root;
};

export const commentRoots = (list: FakeList): SlackMessageJson[] =>
  [...list.items.values()]
    .flatMap((item) => commentRoot(list, item) ?? [])
    .sort((left, right) => Number(right.ts) - Number(left.ts));

/* Slack threads list comments under "<fileId>-<recordId>" as well as the root ts. */
export const commentThread = (
  list: FakeList,
  ts: string
): SlackMessageJson[] => {
  const item = [...list.items.values()].find(
    (candidate) =>
      `${list.id}-${candidate.id}` === ts || candidate.comments?.rootTs === ts
  );
  const root = item === undefined ? undefined : commentRoot(list, item);
  if (item?.comments === undefined || root === undefined) {
    throw new SlackError({ code: "thread_not_found" });
  }
  return [root, ...item.comments.replies];
};

/* A reply posted into a record's comment thread, the way Slack threads list comments. */
export const postComment = (
  workspace: WorkspaceState,
  now: number,
  input: {
    readonly channel: string;
    readonly clientMessageId?: string | undefined;
    readonly text: string;
    readonly threadTs: string;
    readonly user: string;
  }
): SlackMessageJson | undefined => {
  const list = commentListOf(workspace, input.channel);
  const comments = [...(list?.items.values() ?? [])].find(
    (item) => item.comments?.rootTs === input.threadTs
  )?.comments;
  if (comments === undefined) {
    return;
  }
  const earlier =
    input.clientMessageId === undefined
      ? undefined
      : comments.replies.find(
          (reply) =>
            reply.user === input.user &&
            reply.client_msg_id === input.clientMessageId
        );
  if (earlier !== undefined) {
    return earlier;
  }
  const message: SlackMessageJson = {
    ...(input.clientMessageId === undefined
      ? {}
      : { client_msg_id: input.clientMessageId }),
    type: "message",
    user: input.user,
    text: input.text,
    ts: nextTs(workspace, now),
    thread_ts: input.threadTs,
    parent_user_id: SLACKBOT,
  };
  comments.replies.push(message);
  return message;
};
