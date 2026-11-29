import { Option, Schema } from "effect";
import { fakeCanvasSections } from "../canvas/canvas-blocks";
import { SlackError } from "../http/params";
import type {
  FakeCanvas,
  FakeCanvasCommentInput,
  FakeCommentThread,
  FakeList,
} from "./surfaces";
import {
  nextTs,
  type SlackMessageJson,
  type WorkspaceState,
} from "./workspace-state";

const SLACKBOT = "USLACKBOT";
const SHORT_TEMP = /^t:/;

interface CommentThread {
  readonly aliases: readonly string[];
  readonly root: SlackMessageJson;
  readonly thread: FakeCommentThread;
}

const rootOf = (
  thread: FakeCommentThread,
  fields: Omit<SlackMessageJson, "ts" | "type"> & { readonly text: string }
): SlackMessageJson => {
  const users = [
    ...new Set(thread.replies.flatMap((reply) => reply.user ?? [])),
  ];
  return {
    type: "message",
    user: SLACKBOT,
    ts: thread.rootTs,
    thread_ts: thread.rootTs,
    reply_count: thread.replies.length,
    reply_users_count: users.length,
    latest_reply: thread.replies.at(-1)?.ts ?? thread.rootTs,
    reply_users: users.slice(0, 5),
    ...fields,
  };
};

const listThreads = (list: FakeList): CommentThread[] =>
  [...list.items.values()].flatMap((item) =>
    item.comments === undefined
      ? []
      : [
          {
            aliases: [`${list.id}-${item.id}`],
            thread: item.comments,
            root: rootOf(item.comments, {
              subtype: "list_record_comment",
              text: "A comment was added",
              slack_list: { list_id: list.id, list_record_id: item.id },
            }),
          },
        ]
  );

const canvasThreads = (canvas: FakeCanvas): CommentThread[] =>
  canvas.comments.map((thread) => ({
    aliases: [],
    thread,
    root: rootOf(thread, {
      subtype: "document_comment_root",
      text: thread.text,
      document_comment: {
        thread_id:
          thread.sectionId ?? `thread${thread.rootTs.replace(".", "")}`,
        is_archived: false,
        is_visible: true,
      },
    }),
  }));

/* Slack keeps a list's or canvas's comments in a conversation named after the file, one Slackbot root per thread. */
const threadsIn = (
  workspace: WorkspaceState,
  channel: string
): CommentThread[] | undefined => {
  if (!channel.startsWith("C")) {
    return;
  }
  const fileId = `F${channel.slice(1)}`;
  const list = workspace.surfaces.lists.get(fileId);
  if (list !== undefined) {
    return listThreads(list);
  }
  const canvas = workspace.surfaces.canvases.get(fileId);
  return canvas === undefined ? undefined : canvasThreads(canvas);
};

export const commentRoots = (
  workspace: WorkspaceState,
  channel: string
): SlackMessageJson[] | undefined =>
  threadsIn(workspace, channel)
    ?.map(({ root }) => root)
    .sort((left, right) => Number(right.ts) - Number(left.ts));

const SECTION_THREAD = "Qpc:";
const Snippet = Schema.parseJson(Schema.Struct({ mrkdwn: Schema.String }));
const snippetText = Schema.decodeUnknownOption(Snippet);

/* Slack's editor reads `Qpc:<section>` with the block's text to start that block's thread. */
const sectionThreadRoot = (
  workspace: WorkspaceState,
  now: number,
  channel: string,
  ts: string,
  snippet: string | undefined
) => {
  const canvas = workspace.surfaces.canvases.get(`F${channel.slice(1)}`);
  const sectionId = ts
    .slice(SECTION_THREAD.length)
    .replace(SHORT_TEMP, "temp:");
  if (
    canvas === undefined ||
    !fakeCanvasSections(canvas).some(({ id }) => id === sectionId)
  ) {
    throw new SlackError({ code: "thread_not_found" });
  }
  const existing = canvas.comments.find(
    (thread) => thread.sectionId === sectionId
  );
  if (existing !== undefined) {
    return existing.rootTs;
  }
  const thread = {
    rootTs: nextTs(workspace, now),
    sectionId,
    text: Option.getOrUndefined(snippetText(snippet))?.mrkdwn ?? "",
    replies: [],
  };
  canvas.comments.push(thread);
  return thread.rootTs;
};

export const commentThread = (
  workspace: WorkspaceState,
  now: number,
  channel: string,
  requested: string,
  snippet: string | undefined
): SlackMessageJson[] | undefined => {
  if (threadsIn(workspace, channel) === undefined) {
    return;
  }
  const ts = requested.startsWith(SECTION_THREAD)
    ? sectionThreadRoot(workspace, now, channel, requested, snippet)
    : requested;
  const found = threadsIn(workspace, channel)?.find(
    ({ aliases, root }) => root.ts === ts || aliases.includes(ts)
  );
  if (found === undefined) {
    throw new SlackError({ code: "thread_not_found" });
  }
  return [found.root, ...found.thread.replies];
};

export const commentReply = (
  workspace: WorkspaceState,
  now: number,
  rootTs: string,
  reply: { readonly text: string; readonly user: string }
): SlackMessageJson => ({
  type: "message",
  user: reply.user,
  text: reply.text,
  ts: nextTs(workspace, now),
  thread_ts: rootTs,
  parent_user_id: SLACKBOT,
});

/* A reply posted into a comment thread, the way Slack threads list and canvas comments. */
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
  const thread = threadsIn(workspace, input.channel)?.find(
    ({ root }) => root.ts === input.threadTs
  )?.thread;
  if (thread === undefined) {
    return;
  }
  const earlier =
    input.clientMessageId === undefined
      ? undefined
      : thread.replies.find(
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
    ...commentReply(workspace, now, input.threadTs, input),
  };
  thread.replies.push(message);
  return message;
};

/* A comment someone made in Slack on the canvas section whose text is `block`, starting its thread if needed. */
export const commentOnCanvas = (
  workspace: WorkspaceState,
  now: number,
  canvas: FakeCanvas,
  input: FakeCanvasCommentInput
): SlackMessageJson => {
  const existing = canvas.comments.find(({ text }) => text === input.block);
  const thread = existing ?? {
    rootTs: nextTs(workspace, now),
    text: input.block,
    replies: [],
  };
  if (existing === undefined) {
    canvas.comments.push(thread);
  }
  const reply = commentReply(workspace, now, thread.rootTs, input);
  thread.replies.push(reply);
  return reply;
};
