import { Schema } from "effect";
import { AgentIdentityWireId } from "../agents/identity";
import { ChatWorkspaceWireId } from "../chat/ids";
import { Notice } from "../chat/notices/notice";
import { CliCommand, LocalAgentState } from "./local-mcp";
import { SlackEphemeralEvent } from "./slack/slack-command-requests";
import { SlackRequest } from "./slack/slack-request";

export const SignInFlow = Schema.Literal("signIn", "addAccount");
export type SignInFlow = typeof SignInFlow.Type;

export const SignInRequest = Schema.Struct({
  flow: SignInFlow,
  returnTo: Schema.optional(Schema.String),
});
export type SignInRequest = typeof SignInRequest.Type;

export const LinkRequest = Schema.Struct({
  providerId: Schema.optional(Schema.String),
  scopes: Schema.optional(Schema.Array(Schema.String)),
  callbackPath: Schema.String,
  errorPath: Schema.String,
});
export type LinkRequest = typeof LinkRequest.Type;

export const MenuCommand = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  group: Schema.String,
  accelerator: Schema.optional(Schema.String),
  hint: Schema.optional(Schema.String),
});
export type MenuCommand = typeof MenuCommand.Type;

export const UpdateState = Schema.Union(
  Schema.Struct({ status: Schema.Literal("idle") }),
  Schema.Struct({
    status: Schema.Literal("downloading"),
    version: Schema.String,
    percent: Schema.Number,
  }),
  Schema.Struct({ status: Schema.Literal("ready"), version: Schema.String }),
  Schema.Struct({
    status: Schema.Literal("reinstall"),
    version: Schema.String,
    downloadUrl: Schema.String,
  })
);
export type UpdateState = typeof UpdateState.Type;

export const SlackHistoryRequest = Schema.Struct({
  workspaceId: ChatWorkspaceWireId,
  conversationId: Schema.String,
});
export type SlackHistoryRequest = typeof SlackHistoryRequest.Type;

export const SlackThreadRequest = Schema.Struct({
  ...SlackHistoryRequest.fields,
  rootId: Schema.String,
});
export type SlackThreadRequest = typeof SlackThreadRequest.Type;

export const SlackTypingRequest = Schema.Struct({
  ...SlackHistoryRequest.fields,
  threadRootId: Schema.NullOr(Schema.String),
});
export type SlackTypingRequest = typeof SlackTypingRequest.Type;

export const SlackSignInRequest = Schema.Struct({
  teamId: Schema.String,
  domain: Schema.NullOr(Schema.String),
  email: Schema.NullOr(Schema.String),
  fresh: Schema.Boolean,
});
export type SlackSignInRequest = typeof SlackSignInRequest.Type;

export const SlackSignInOutcome = Schema.Literal(
  "signed_in",
  "cancelled",
  "timed_out",
  "failed"
);
export type SlackSignInOutcome = typeof SlackSignInOutcome.Type;

export const SlackWorkspaceRef = Schema.Struct({
  workspaceId: ChatWorkspaceWireId,
  teamId: Schema.String,
});
export type SlackWorkspaceRef = typeof SlackWorkspaceRef.Type;

export const SlackImportStatus = Schema.Literal(
  "ok",
  "signed_out",
  "account_mismatch",
  "off"
);
export type SlackImportStatus = typeof SlackImportStatus.Type;

export const SlackImportStatuses = Schema.Array(
  Schema.Struct({ workspaceId: ChatWorkspaceWireId, status: SlackImportStatus })
);
export type SlackImportStatuses = typeof SlackImportStatuses.Type;

export const WindowTheme = Schema.Struct({
  background: Schema.String,
  mode: Schema.Literal("dark", "light"),
});
export type WindowTheme = typeof WindowTheme.Type;

export const LocalMcpClient = Schema.Struct({
  client: Schema.String,
  identityId: AgentIdentityWireId,
});
export type LocalMcpClient = typeof LocalMcpClient.Type;

export const LocalMcpStatus = Schema.Struct({
  running: Schema.Boolean,
  cli: CliCommand,
  agents: Schema.Array(LocalAgentState),
  clients: Schema.Array(LocalMcpClient),
});
export type LocalMcpStatus = typeof LocalMcpStatus.Type;

export const LocalMcpChange = Schema.Struct({
  forget: Schema.optional(Schema.String),
  set: Schema.optional(LocalAgentState),
});
export type LocalMcpChange = typeof LocalMcpChange.Type;

export const DesktopInvoke = {
  cancelRead: Schema.String,
  openSlack: Schema.String,
  prepareSlackSignIn: Schema.NullOr(Schema.String),
  turnOffSlackFullSync: SlackWorkspaceRef,
  refreshSlackImport: Schema.Null,
  importSlackHistory: SlackHistoryRequest,
  importSlackThread: SlackThreadRequest,
  sendSlackTyping: SlackTypingRequest,
  requestSlackImport: Schema.Null,
  signIn: SignInRequest,
  link: LinkRequest,
  setMenu: Schema.Array(MenuCommand),
  setBadge: Schema.Number,
  setWindowTheme: Schema.NullOr(WindowTheme),
  notify: Schema.typeSchema(Notice),
  requestUpdate: Schema.Null,
  installUpdate: Schema.Null,
  showDownload: Schema.String,
} as const;
export type DesktopInvoke = {
  readonly [K in keyof typeof DesktopInvoke]: (typeof DesktopInvoke)[K]["Type"];
};

export const DesktopRead = {
  deviceCacheKey: Schema.String,
  resumedUpdate: Schema.Boolean,
  webUrl: Schema.String,
} as const;
export type DesktopRead = {
  readonly [K in keyof typeof DesktopRead]: (typeof DesktopRead)[K]["Type"];
};

export const DesktopCall = {
  slackRequest: { input: SlackRequest, output: Schema.Unknown },
  localMcp: { input: LocalMcpChange, output: LocalMcpStatus },
  signInSlack: { input: SlackSignInRequest, output: SlackSignInOutcome },
} as const;
export type DesktopCallInput = {
  readonly [K in keyof typeof DesktopCall]: (typeof DesktopCall)[K]["input"]["Type"];
};
export type DesktopCallRequest = {
  readonly [K in keyof typeof DesktopCall]: (typeof DesktopCall)[K]["input"]["Encoded"];
};
export type DesktopCallOutput = {
  readonly [K in keyof typeof DesktopCall]: (typeof DesktopCall)[K]["output"]["Type"];
};

export const UploadProgress = Schema.Struct({
  id: Schema.String,
  fraction: Schema.Number,
});

export const SavedDownload = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  completed: Schema.Boolean,
});
export type SavedDownload = typeof SavedDownload.Type;

export const DesktopEvent = {
  slackLink: Schema.String,
  command: Schema.String,
  signInFailed: Schema.String,
  update: UpdateState,
  slackImport: SlackImportStatuses,
  notice: Notice,
  noticeRetracted: Schema.String,
  slackEphemeral: SlackEphemeralEvent,
  uploadProgress: UploadProgress,
  download: SavedDownload,
} as const;
export type DesktopEvent = {
  readonly [K in keyof typeof DesktopEvent]: (typeof DesktopEvent)[K]["Type"];
};
