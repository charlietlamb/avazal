import {
  type FakePostInput,
  type Posted,
  postMessage,
} from "../messages/messages";
import type { SlackMessageJson, WorkspaceState } from "./workspace-state";

export interface FakeAgentInput {
  readonly id: string;
  readonly ignoresApps?: boolean;
  readonly name: string;
  readonly reply: string;
}

export interface FakeAppMention {
  readonly agent: string;
  readonly channel: string;
  readonly threadTs: string;
  readonly ts: string;
  readonly user: string;
}

const MARKUP_MENTION = /<@([UW][A-Z0-9]+)(?:\|[^>]*)?>/g;

const userElements = (node: unknown): readonly string[] => {
  if (Array.isArray(node)) {
    return node.flatMap(userElements);
  }
  if (typeof node !== "object" || node === null) {
    return [];
  }
  const element = node as {
    readonly elements?: unknown;
    readonly type?: unknown;
    readonly user_id?: unknown;
  };
  return element.type === "user" && typeof element.user_id === "string"
    ? [element.user_id]
    : userElements(element.elements);
};

export const mentioned = (input: FakePostInput, message: SlackMessageJson) =>
  new Set(
    input.blocks === undefined
      ? [...input.text.matchAll(MARKUP_MENTION)].flatMap((match) =>
          match[1] === undefined ? [] : [match[1]]
        )
      : userElements(message.blocks)
  );

const agentAuthor = (agentId: string, name: string) => {
  const botId = `B${agentId.slice(1)}`;
  return {
    bot_id: botId,
    app_id: `A${agentId.slice(1)}`,
    bot_profile: { id: botId, name, icons: {}, deleted: false },
  };
};

export const answerMentions = (
  workspace: WorkspaceState,
  now: number,
  input: FakePostInput,
  posted: Posted
): readonly Posted[] => {
  const conversation = workspace.conversations.get(posted.channel);
  if (conversation === undefined) {
    return [];
  }
  const threadTs = posted.message.thread_ts ?? posted.ts;
  return [...mentioned(input, posted.message)].flatMap((agentId) => {
    const agent = workspace.agents.get(agentId);
    if (
      agent === undefined ||
      input.user === agentId ||
      (agent.ignoresApps === true && posted.message.bot_id !== undefined) ||
      !conversation.members.has(agentId)
    ) {
      return [];
    }
    workspace.appMentions.push({
      agent: agentId,
      channel: posted.channel,
      threadTs,
      ts: posted.ts,
      user: input.user,
    });
    return [
      postMessage(workspace, now, {
        channel: posted.channel,
        user: agentId,
        text: agent.reply,
        threadTs,
        extra: agentAuthor(agentId, agent.name),
      }),
    ];
  });
};
