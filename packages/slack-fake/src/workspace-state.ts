import { SlackError } from "./params";

export type JsonObject = Readonly<Record<string, unknown>>;

export interface FakeTeam {
  readonly domain: string;
  readonly icon: JsonObject;
  readonly id: string;
  readonly name: string;
}

interface SlackReactionJson {
  readonly count: number;
  readonly name: string;
  readonly users: readonly string[];
}

export interface SlackMessageJson {
  readonly edited?: { readonly ts: string; readonly user: string };
  readonly latest_reply?: string;
  readonly reactions?: readonly SlackReactionJson[];
  readonly reply_count?: number;
  readonly reply_users?: readonly string[];
  readonly reply_users_count?: number;
  readonly subtype?: string;
  readonly text: string;
  readonly thread_ts?: string;
  readonly ts: string;
  readonly type: "message";
  readonly user?: string;
  readonly [key: string]: unknown;
}

export interface SlackUserJson {
  readonly id: string;
  readonly name: string;
  readonly [key: string]: unknown;
}

export type FakeConversationKind =
  | "public_channel"
  | "private_channel"
  | "im"
  | "mpim";

export interface FakeConversation {
  archived: boolean;
  readonly created: number;
  readonly creator: string;
  readonly id: string;
  readonly isGeneral: boolean;
  readonly kind: FakeConversationKind;
  readonly lastRead: Map<string, string>;
  readonly members: Set<string>;
  messages: SlackMessageJson[];
  readonly name: string | undefined;
  readonly purpose: string;
  readonly replies: Map<string, SlackMessageJson[]>;
  readonly topic: string;
}

export interface FakeToken {
  readonly appId?: string;
  readonly revoked: boolean;
  readonly scopes: readonly string[];
  readonly teamId: string;
  readonly userId: string;
}

export interface FakeScheduled {
  readonly blocks: readonly unknown[] | undefined;
  readonly broadcast: boolean;
  readonly channel: string;
  readonly createdAt: number;
  readonly id: string;
  readonly postAt: number;
  readonly text: string;
  readonly threadTs: string | undefined;
  readonly user: string;
}

export interface FakeFile {
  bytes: ArrayBuffer | undefined;
  readonly created: number;
  readonly id: string;
  mimeType: string | undefined;
  readonly name: string;
  readonly shares: Map<string, { ts: string; thread_ts?: string }[]>;
  readonly snippetType: string | undefined;
  title: string;
  readonly user: string;
}

export interface WorkspaceState {
  readonly conversations: Map<string, FakeConversation>;
  readonly emoji: Map<string, string>;
  readonly files: Map<string, FakeFile>;
  installed: boolean;
  lastTsMicros: number;
  readonly scheduled: Map<string, FakeScheduled>;
  sequence: number;
  readonly team: FakeTeam;
  readonly tokens: Map<string, FakeToken>;
  readonly users: Map<string, SlackUserJson>;
}

export const makeWorkspaceState = (team: FakeTeam): WorkspaceState => ({
  conversations: new Map(),
  emoji: new Map(),
  files: new Map(),
  installed: true,
  lastTsMicros: 0,
  scheduled: new Map(),
  sequence: 0,
  team,
  tokens: new Map(),
  users: new Map(),
});

const MICROS = 1_000_000;

export const nextSequence = (workspace: WorkspaceState) => {
  workspace.sequence += 1;
  return workspace.sequence;
};

export const nextTs = (workspace: WorkspaceState, nowMillis: number) => {
  const micros = Math.max(nowMillis * 1000, workspace.lastTsMicros + 1);
  workspace.lastTsMicros = micros;
  const seconds = Math.floor(micros / MICROS);
  return `${seconds}.${String(micros % MICROS).padStart(6, "0")}`;
};

export const tsMicros = (ts: string) => {
  const [seconds = "0", fraction = ""] = ts.split(".");
  return Number(seconds) * MICROS + Number(fraction.padEnd(6, "0"));
};

export const conversationOf = (workspace: WorkspaceState, id: string) => {
  const conversation = workspace.conversations.get(id);
  if (conversation === undefined) {
    throw new SlackError("channel_not_found");
  }
  return conversation;
};

export const isPublic = (conversation: FakeConversation) =>
  conversation.kind === "public_channel";

export const visibleConversation = (
  workspace: WorkspaceState,
  id: string,
  userId: string
) => {
  const conversation = conversationOf(workspace, id);
  if (!(isPublic(conversation) || conversation.members.has(userId))) {
    throw new SlackError("channel_not_found");
  }
  return conversation;
};

export const joinedConversation = (
  workspace: WorkspaceState,
  id: string,
  userId: string
) => {
  const conversation = visibleConversation(workspace, id, userId);
  if (!conversation.members.has(userId)) {
    throw new SlackError("not_in_channel");
  }
  return conversation;
};

export const liveTokenHolders = (workspace: WorkspaceState) =>
  new Set(
    [...workspace.tokens.values()]
      .filter((token) => !token.revoked)
      .map((token) => token.userId)
  );

export const audienceOf = (
  workspace: WorkspaceState,
  conversation: FakeConversation
) => {
  const holders = liveTokenHolders(workspace);
  return [...conversation.members].filter((userId) => holders.has(userId));
};

export const issueToken = (
  workspace: WorkspaceState,
  userId: string,
  scopes: readonly string[],
  appId?: string
) => {
  const kind = appId === undefined ? "xoxp" : "xoxb";
  const token = `${kind}-${workspace.team.id}-${userId}-${nextSequence(workspace)}`;
  workspace.tokens.set(token, {
    revoked: false,
    scopes,
    teamId: workspace.team.id,
    userId,
    ...(appId === undefined ? {} : { appId }),
  });
  return token;
};

export const revokeTokens = (
  workspace: WorkspaceState,
  matches: (token: FakeToken) => boolean
) => {
  for (const [value, token] of workspace.tokens) {
    if (matches(token)) {
      workspace.tokens.set(value, { ...token, revoked: true });
    }
  }
};
