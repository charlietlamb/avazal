import type { SlackMessage } from "@avazal/slack/schemas/messages/message";
import type { UserInfo } from "@avazal/slack/schemas/responses";
import { SlackError } from "../http/params";
import type { FakeAgentInput, FakeAppMention } from "./agents";
import type { SurfaceState } from "./surfaces";

export type JsonObject = Readonly<Record<string, unknown>>;

export interface FakeTeam {
  readonly domain: string;
  readonly icon: JsonObject;
  readonly id: string;
  readonly name: string;
}

type SlackMessageEncoded = typeof SlackMessage.Encoded;
type SlackReactionEncoded = NonNullable<
  SlackMessageEncoded["reactions"]
>[number];
type SlackUserEncoded = (typeof UserInfo.Encoded)["user"];

interface SlackReactionJson extends SlackReactionEncoded {
  readonly users: readonly string[];
}

export interface SlackMessageJson extends SlackMessageEncoded {
  readonly edited?: { readonly ts: string; readonly user: string };
  readonly reactions?: readonly SlackReactionJson[];
  readonly text: string;
  readonly type: "message";
  readonly [key: string]: unknown;
}

export interface SlackUserJson extends SlackUserEncoded {
  readonly name: string;
  readonly profile?: SlackUserEncoded["profile"] & JsonObject;
  readonly [key: string]: unknown;
}

export type FakeConversationKind =
  | "public_channel"
  | "private_channel"
  | "im"
  | "mpim";

export interface FakeTab {
  readonly fileId: string;
  readonly label?: string;
  readonly type: "canvas" | "list";
}

export interface FakeConversation {
  archived: boolean;
  readonly created: number;
  readonly creator: string;
  externalHost: string | null;
  readonly id: string;
  readonly isGeneral: boolean;
  readonly kind: FakeConversationKind;
  readonly lastRead: Map<string, string>;
  readonly members: Set<string>;
  messages: SlackMessageJson[];
  name: string | undefined;
  purpose: string;
  readonly replies: Map<string, SlackMessageJson[]>;
  readonly tabs: FakeTab[];
  topic: string;
}

export interface FakeUsergroup {
  readonly description: string;
  readonly handle: string;
  readonly id: string;
  readonly name: string;
  readonly users: readonly string[];
}

export interface FakePresence {
  away: boolean;
  clients: number;
  schedule: { readonly start: number; readonly end: number } | undefined;
  snoozeUntil: number | undefined;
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

export interface FakePreview {
  readonly height: number;
  readonly thumb: {
    readonly bytes: ArrayBuffer;
    readonly height: number;
    readonly kind: "image" | "video";
    readonly mimeType: string;
    readonly width: number;
  };
  readonly tiny?: string;
  readonly width: number;
}

export interface FakeFile {
  bytes: ArrayBuffer | undefined;
  readonly created: number;
  readonly id: string;
  mimeType: string | undefined;
  readonly name: string;
  readonly preview?: FakePreview;
  readonly shares: Map<string, { ts: string; thread_ts?: string }[]>;
  readonly snippetType: string | undefined;
  title: string;
  urlVersion?: number;
  readonly user: string;
}

export interface WorkspaceState {
  readonly agents: Map<string, FakeAgentInput>;
  readonly appMentions: FakeAppMention[];
  readonly conversations: Map<string, FakeConversation>;
  readonly emoji: Map<string, string>;
  readonly files: Map<string, FakeFile>;
  lastTsMicros: number;
  readonly presence: Map<string, FakePresence>;
  readonly scheduled: Map<string, FakeScheduled>;
  sequence: number;
  readonly surfaces: SurfaceState;
  readonly team: FakeTeam;
  readonly tokens: Map<string, FakeToken>;
  readonly usergroups: Map<string, FakeUsergroup>;
  readonly users: Map<string, SlackUserJson>;
}

export const makeWorkspaceState = (team: FakeTeam): WorkspaceState => ({
  agents: new Map(),
  appMentions: [],
  conversations: new Map(),
  emoji: new Map(),
  files: new Map(),
  lastTsMicros: 0,
  scheduled: new Map(),
  sequence: 0,
  presence: new Map(),
  surfaces: {
    bookmarks: new Map(),
    canvases: new Map(),
    lists: new Map(),
    listsAllowed: true,
  },
  team,
  tokens: new Map(),
  usergroups: new Map(),
  users: new Map(),
});

export const presenceOf = (workspace: WorkspaceState, userId: string) => {
  const existing = workspace.presence.get(userId);
  if (existing !== undefined) {
    return existing;
  }
  const created: FakePresence = {
    away: false,
    clients: 0,
    schedule: undefined,
    snoozeUntil: undefined,
  };
  workspace.presence.set(userId, created);
  return created;
};

const MICROS = 1_000_000;

export const nextSequence = (workspace: WorkspaceState) => {
  workspace.sequence += 1;
  return workspace.sequence;
};

export const nextTs = (workspace: WorkspaceState, nowMillis: number) => {
  const micros = Math.max(nowMillis * 1000, workspace.lastTsMicros + 1);
  workspace.lastTsMicros = micros;
  return tsOfMicros(micros);
};

export const tsOfMicros = (micros: number) =>
  `${Math.floor(micros / MICROS)}.${String(micros % MICROS).padStart(6, "0")}`;

export const tsMicros = (ts: string) => {
  const [seconds = "0", fraction = ""] = ts.split(".");
  return Number(seconds) * MICROS + Number(fraction.padEnd(6, "0"));
};

export const conversationOf = (workspace: WorkspaceState, id: string) => {
  const conversation = workspace.conversations.get(id);
  if (conversation === undefined) {
    throw new SlackError({ code: "channel_not_found" });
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
    throw new SlackError({ code: "channel_not_found" });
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
    throw new SlackError({ code: "not_in_channel" });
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
